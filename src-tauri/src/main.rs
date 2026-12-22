// Prevents additional console window on Windows in release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::OnceLock;
use std::time::{Duration, Instant};

use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, Size};

static APP_HANDLE: OnceLock<AppHandle> = OnceLock::new();
static LAST_PRESS_MS: std::sync::Mutex<Option<Instant>> = std::sync::Mutex::new(None);
static BACKSLASH_DOWN: AtomicBool = AtomicBool::new(false);

fn data_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;
    Ok(dir.join("data.json"))
}

#[tauri::command]
fn load_data(app: AppHandle) -> Result<Option<String>, String> {
    let path = data_file_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    fs::read_to_string(path)
        .map(Some)
        .map_err(|e| format!("Failed to read data file: {e}"))
}

#[tauri::command]
fn save_data(app: AppHandle, payload: String) -> Result<(), String> {
    let path = data_file_path(&app)?;
    fs::write(path, payload).map_err(|e| format!("Failed to write data file: {e}"))
}

#[tauri::command]
fn set_ignore_cursor(window: tauri::WebviewWindow, ignore: bool) -> Result<(), String> {
    window
        .set_ignore_cursor_events(ignore)
        .map_err(|e| format!("Failed to set ignore cursor: {e}"))
}

#[tauri::command]
fn set_island_bounds(window: tauri::WebviewWindow, width: f64, height: f64) -> Result<(), String> {
    window
        .set_size(Size::Logical(LogicalSize::new(width, height)))
        .map_err(|e| format!("Failed to resize window: {e}"))?;
    if let Ok(Some(monitor)) = window.primary_monitor() {
        let monitor_pos = monitor.position();
        let monitor_size = monitor.size();
        if let Ok(win_size) = window.outer_size() {
            let x = monitor_pos.x + (monitor_size.width as i32 - win_size.width as i32) / 2;
            let y = monitor_pos.y;
            let _ = window.set_position(PhysicalPosition::new(x, y));
        }
    }
    Ok(())
}

fn position_top_center(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        if let Ok(Some(monitor)) = window.primary_monitor() {
            let monitor_pos = monitor.position();
            let monitor_size = monitor.size();
            if let Ok(win_size) = window.outer_size() {
                let x = monitor_pos.x + (monitor_size.width as i32 - win_size.width as i32) / 2;
                let y = monitor_pos.y;
                let _ = window.set_position(PhysicalPosition::new(x, y));
            }
        }
    }
}

#[cfg(windows)]
fn start_double_backslash_listener() {
    use windows_sys::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::VK_OEM_5;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, DispatchMessageW, GetMessageW, SetWindowsHookExW, TranslateMessage,
        KBDLLHOOKSTRUCT, MSG, WH_KEYBOARD_LL, WM_KEYDOWN, WM_KEYUP, WM_SYSKEYDOWN, WM_SYSKEYUP,
    };

    unsafe extern "system" fn keyboard_proc(
        n_code: i32,
        w_param: WPARAM,
        l_param: LPARAM,
    ) -> LRESULT {
        if n_code >= 0 {
            let kb = *(l_param as *const KBDLLHOOKSTRUCT);
            let vk = kb.vkCode as u16;
            if vk == VK_OEM_5 {
                let msg = w_param as u32;
                if msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN {
                    // Ignore key auto-repeat while held down
                    if !BACKSLASH_DOWN.swap(true, Ordering::SeqCst) {
                        let now = Instant::now();
                        let mut trigger = false;
                        if let Ok(mut guard) = LAST_PRESS_MS.lock() {
                            if let Some(prev) = *guard {
                                if now.duration_since(prev) <= Duration::from_millis(320) {
                                    *guard = None;
                                    trigger = true;
                                } else {
                                    *guard = Some(now);
                                }
                            } else {
                                *guard = Some(now);
                            }
                        }

                        if trigger {
                            if let Some(app) = APP_HANDLE.get() {
                                if let Some(win) = app.get_webview_window("main") {
                                    let _ = win.set_ignore_cursor_events(false);
                                    let _ = win.show();
                                }
                                let _ = app.emit("toggle-island", ());
                            }
                        }
                    }
                } else if msg == WM_KEYUP || msg == WM_SYSKEYUP {
                    BACKSLASH_DOWN.store(false, Ordering::SeqCst);
                }
            }
        }
        CallNextHookEx(std::ptr::null_mut(), n_code, w_param, l_param)
    }

    std::thread::spawn(|| unsafe {
        let hook = SetWindowsHookExW(WH_KEYBOARD_LL, Some(keyboard_proc), std::ptr::null_mut(), 0);
        if hook.is_null() {
            return;
        }
        let mut msg: MSG = std::mem::zeroed();
        while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    });
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let handle = app.handle().clone();
            let _ = APP_HANDLE.set(handle.clone());

            position_top_center(&handle);

            // Minimal system tray menu
            let toggle_item = MenuItem::with_id(app, "toggle", "Toggle Island (\\\\)", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit Island", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&toggle_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Island — double-tap \\ to toggle")
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "toggle" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.set_ignore_cursor_events(false);
                            let _ = win.show();
                        }
                        let _ = app.emit("toggle-island", ());
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            let _tray = tray_builder.build(app)?;

            #[cfg(windows)]
            start_double_backslash_listener();

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_data,
            save_data,
            set_ignore_cursor,
            set_island_bounds
        ])
        .run(tauri::generate_context!())
        .expect("error while running Island");
}

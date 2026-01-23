/*
[INPUT]  : Executable Path (String)
[OUTPUT] : Base64 PNG Data (String)
[POS]    : Tauri Core / Icon Extraction Module
[DECISION]: Use Windows Shell32 API to extract icons, convert HICON to PNG via GDI+ and Image crate, returning Base64 for direct frontend rendering.
*/
use windows::Win32::Storage::FileSystem::FILE_FLAGS_AND_ATTRIBUTES;

use std::path::Path;
use windows::Win32::UI::Shell::{SHGetFileInfoW, SHFILEINFOW, SHGFI_ICON, SHGFI_LARGEICON};


use windows::Win32::Graphics::Gdi::{GetObjectW, DeleteObject, GetDC, ReleaseDC, GetDIBits, BITMAP, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS};
use windows::Win32::UI::WindowsAndMessaging::{GetIconInfo, DestroyIcon, HICON};
use std::ffi::OsStr;
use std::os::windows::ffi::OsStrExt;
use base64::{Engine as _, engine::general_purpose};
use image::{RgbaImage, ImageEncoder};
use std::mem;

// Helper to convert string path to PCWSTR
fn to_pcwstr(path: &str) -> Vec<u16> {
    OsStr::new(path)
        .encode_wide()
        .chain(Some(0))
        .collect()
}

// Convert HICON to Base64 PNG
fn hicon_to_base64(hicon: HICON) -> Option<String> {
    unsafe {
        let mut icon_info = mem::zeroed();
        // GetIconInfo returns BOOL in 0.48, but might return Result in some versions or bindings configuration.
        // In windows 0.58, it returns a Result<()>.
        if GetIconInfo(hicon, &mut icon_info).is_err() {
            return None;
        }
        
        // We ensure we clean up the bitmaps created by GetIconInfo
        let _color_bmp_guard = scopeguard::guard(icon_info.hbmColor, |h| { let _ = DeleteObject(h); });
        let _mask_bmp_guard = scopeguard::guard(icon_info.hbmMask, |h| { let _ = DeleteObject(h); });

        let mut bitmap: BITMAP = mem::zeroed();
        if GetObjectW(icon_info.hbmColor, mem::size_of::<BITMAP>() as i32, Some(&mut bitmap as *mut _ as *mut _)) == 0 {
            return None;
        }

        let width = bitmap.bmWidth;
        let height = bitmap.bmHeight;
        let size = (width * height * 4) as usize;
        let mut pixels: Vec<u8> = vec![0; size];

        let mut bi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: width,
                biHeight: -height, // Negative for top-down
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0, // Extract the u32 value from the newtype
                ..mem::zeroed()
            },
            ..mem::zeroed()
        };

        let dc = GetDC(None);
        let result = GetDIBits(
            dc,
            icon_info.hbmColor,
            0,
            height as u32,
            Some(pixels.as_mut_ptr() as *mut _),
            &mut bi,
            DIB_RGB_COLORS,
        );
        ReleaseDC(None, dc);

        if result == 0 {
            return None;
        }

        // Convert BGRA to RGBA
        for chunk in pixels.chunks_mut(4) {
            let b = chunk[0];
            let r = chunk[2];
            chunk[0] = r;
            chunk[2] = b;
        }

        // Use image crate to save as PNG
        if let Some(img_buffer) = RgbaImage::from_raw(width as u32, height as u32, pixels) {
             let mut png_data = Vec::new();
             let encoder = image::codecs::png::PngEncoder::new(&mut png_data);
             if encoder.write_image(&img_buffer, width as u32, height as u32, image::ColorType::Rgba8.into()).is_ok() {
                 let b64 = general_purpose::STANDARD.encode(&png_data);
                 return Some(format!("data:image/png;base64,{}", b64));
             }
        }
        
        None
    }
}

#[tauri::command]
pub fn get_app_icon(path: String) -> Result<String, String> {
    // Only verify file existence on Windows
    if !Path::new(&path).exists() {
        return Err("File does not exist".to_string());
    }

    unsafe {
        let mut shfi: SHFILEINFOW = mem::zeroed();
        let path_wide = to_pcwstr(&path);
        
        let result = SHGetFileInfoW(
            windows::core::PCWSTR(path_wide.as_ptr()), 
            FILE_FLAGS_AND_ATTRIBUTES(0), 
            Some(&mut shfi), 
            mem::size_of::<SHFILEINFOW>() as u32, 
            SHGFI_ICON | SHGFI_LARGEICON
        );

        if result == 0 {
            return Err("Failed to get file info".to_string());
        }
        
        // Ensure icon handle is destroyed
        let _icon_guard = scopeguard::guard(shfi.hIcon, |h| { let _ = DestroyIcon(h); });

        match hicon_to_base64(shfi.hIcon) {
            Some(b64) => Ok(b64),
            None => Err("Failed to convert icon".to_string())
        }
    }
}

use serial_util::core::serial_manager::SerialManager;
use serial_util::core::port_sharing_manager::{PortSharingManager, SharingStatus};
use serial_util::core::com0com_manager::Com0comManager;
use tauri::State;
use tokio::sync::Mutex;
use serde::{Deserialize, Serialize};
use serialport::{DataBits, FlowControl, Parity, StopBits, SerialPortType};

// Generic helper to map any error to String
fn to_string_err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

#[derive(Debug, Deserialize)]
pub struct SerialConfig {
    pub port_name: String,
    pub baud_rate: u32,
    pub data_bits: u8,
    pub flow_control: String,
    pub parity: String,
    pub stop_bits: u8,
    #[serde(default = "default_timeout")]
    pub timeout: u64, // ms
}

fn default_timeout() -> u64 {
    10
}

impl SerialConfig {
    fn to_params(&self) -> Result<(DataBits, FlowControl, Parity, StopBits), String> {
        let data_bits = match self.data_bits {
            5 => DataBits::Five,
            6 => DataBits::Six,
            7 => DataBits::Seven,
            8 => DataBits::Eight,
            _ => return Err(format!("Invalid data bits: {}", self.data_bits)),
        };

        let flow_control = match self.flow_control.as_str() {
            "None" => FlowControl::None,
            "Software" => FlowControl::Software,
            "Hardware" => FlowControl::Hardware,
            _ => return Err(format!("Invalid flow control: {}", self.flow_control)),
        };

        let parity = match self.parity.as_str() {
            "None" => Parity::None,
            "Odd" => Parity::Odd,
            "Even" => Parity::Even,
            _ => return Err(format!("Invalid parity: {}", self.parity)),
        };

        let stop_bits = match self.stop_bits {
            1 => StopBits::One,
            2 => StopBits::Two,
            _ => return Err(format!("Invalid stop bits: {}", self.stop_bits)),
        };

        Ok((data_bits, flow_control, parity, stop_bits))
    }
}

#[derive(Debug, Serialize, Clone)]
pub struct PortInfo {
    pub port_name: String,
    pub product_name: Option<String>,
}

use std::collections::HashMap;

#[derive(Deserialize)]
struct Win32SerialPort {
    #[serde(rename = "DeviceID")]
    device_id: String,
    #[serde(rename = "Name")]
    name: String,
}

fn get_win32_port_names() -> HashMap<String, String> {
    let mut map = HashMap::new();
    
    // Only run on Windows
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        
        let output = std::process::Command::new("powershell")
            .args(["-NoProfile", "-Command", "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Get-CimInstance Win32_SerialPort | Select-Object DeviceID, Name | ConvertTo-Json"])
            .creation_flags(0x08000000) // CREATE_NO_WINDOW
            .output();

        if let Ok(output) = output {
            if output.status.success() {
                let stdout = String::from_utf8_lossy(&output.stdout);
                // Handle single object vs array vs empty
                if let Ok(ports) = serde_json::from_str::<Vec<Win32SerialPort>>(&stdout) {
                    for port in ports {
                        map.insert(port.device_id, port.name);
                    }
                } else if let Ok(port) = serde_json::from_str::<Win32SerialPort>(&stdout) {
                     map.insert(port.device_id, port.name);
                }
            }
        }
    }
    
    map
}

#[tauri::command]
pub async fn get_ports() -> Result<Vec<PortInfo>, String> {
    let friendly_names = get_win32_port_names();

    let mut ports: Vec<PortInfo> = serialport::available_ports()
        .map_err(|e: serialport::Error| e.to_string())?
        .into_iter()
        //.filter(|p| !p.port_name.to_lowercase().starts_with("cnc")) // Filter removed to allow CNC ports
        .map(|p| {
            // Try to get name from Windows WMI first (matches Device Manager)
            let wmi_name = friendly_names.get(&p.port_name).cloned();

            // Fallback to library detection
            let product_name = match wmi_name {
                Some(name) => Some(name),
                None => match p.port_type {
                    SerialPortType::UsbPort(info) => {
                        let product = info.product.unwrap_or_default();
                        let manufacturer = info.manufacturer.unwrap_or_default();
                        if !product.is_empty() {
                            Some(product)
                        } else if !manufacturer.is_empty() {
                            Some(manufacturer)
                        } else {
                            Some("USB Device".to_string())
                        }
                    },
                    SerialPortType::BluetoothPort => Some("Bluetooth Device".to_string()),
                    SerialPortType::PciPort => Some("PCI Device".to_string()),
                    SerialPortType::Unknown => Some("Standard Serial Port".to_string()),
                }
            };
            
            PortInfo {
                port_name: p.port_name,
                product_name,
            }
        })
        .collect();
    
    // Natural Sort (e.g., COM9 before COM10), with standard COM ports first
    ports.sort_by(|a, b| {
        let is_com_a = a.port_name.to_uppercase().starts_with("COM");
        let is_com_b = b.port_name.to_uppercase().starts_with("COM");

        if is_com_a && !is_com_b {
            return std::cmp::Ordering::Less;
        } else if !is_com_a && is_com_b {
            return std::cmp::Ordering::Greater;
        }

        // Both are same category (both COM or both non-COM), use natural sort
        // Extract numeric part if possible
        let extract_num = |s: &str| -> Option<u32> {
            s.chars()
             .skip_while(|c| !c.is_ascii_digit())
             .take_while(|c| c.is_ascii_digit())
             .collect::<String>()
             .parse::<u32>()
             .ok()
        };

        let num_a = extract_num(&a.port_name);
        let num_b = extract_num(&b.port_name);

        match (num_a, num_b) {
            (Some(na), Some(nb)) => na.cmp(&nb),
            _ => a.port_name.cmp(&b.port_name),
        }
    });

    Ok(ports)
}

#[tauri::command]
pub async fn connect(
    state: State<'_, Mutex<SerialManager>>,
    config: SerialConfig,
) -> Result<(), String> {
    // Note: SerialManager now handles its own locking per-port internally in terms of Map access, 
    // but the struct itself is mutex guarded by Tauri manager.
    let manager = state.lock().await; // Lock the manager wrapper
    let (data_bits, flow_control, parity, stop_bits) = config.to_params()?;
    
    // Use configured timeout, default to 10ms if not explicitly set (though serde default handles it)
    let timeout = if config.timeout == 0 { 10 } else { config.timeout };

    manager.open(
        &config.port_name,
        serial_util::core::serial_manager::OpenPortParams {
            baud_rate: config.baud_rate,
            data_bits,
            flow_control,
            parity,
            stop_bits,
            timeout: std::time::Duration::from_millis(timeout),
        }
    ).map_err(to_string_err)?;
    Ok(())
}

#[tauri::command]
pub async fn disconnect(state: State<'_, Mutex<SerialManager>>, port_name: String) -> Result<(), String> {
    let manager = state.lock().await;
    manager.close(&port_name).map_err(to_string_err)?;
    Ok(())
}

#[tauri::command]
pub async fn send(
    state: State<'_, Mutex<SerialManager>>, 
    script_manager: State<'_, crate::scripting::ScriptManager>, 
    port_name: String, 
    content: Vec<u8>
) -> Result<(), String> {
    let final_content = script_manager.run_pre_send(content)?;
    let manager = state.lock().await;
    manager.write(&port_name, &final_content).await.map_err(to_string_err)?;
    Ok(())
}

#[tauri::command]
pub async fn set_script(state: State<'_, crate::scripting::ScriptManager>, script_type: String, content: String) -> Result<(), String> {
    let cmd = if content.trim().is_empty() { None } else { Some(content) };
    match script_type.as_str() {
        "pre_send" => state.set_pre_send_cmd(cmd),
        "rx" => state.set_rx_cmd(cmd),
        _ => return Err(format!("Invalid script type or not supported: {}", script_type)),
    }
    Ok(())
}

// ============== 端口共享功能 ==============

/// 检测 com0com 是否已安装
#[tauri::command]
pub async fn check_com0com_installed() -> bool {
    Com0comManager::is_installed()
}



/// 获取虚拟端口对列表
#[tauri::command]
pub async fn get_virtual_pairs(state: State<'_, Mutex<PortSharingManager>>) -> Result<Vec<serial_util::core::com0com_manager::PortPair>, String> {
    let manager = state.lock().await;
    let com0com = manager.com0com().ok_or("com0com not installed")?;
    com0com.list_pairs().map_err(to_string_err)
}

/// 创建虚拟端口对
#[tauri::command]
pub async fn create_virtual_pair(
    state: State<'_, Mutex<PortSharingManager>>,
    mut name_a: String, 
    name_b: String
) -> Result<serial_util::core::com0com_manager::PortPair, String> {
    let manager = state.lock().await; 
    let com0com = manager.com0com().ok_or("com0com not installed")?; 
    
    // Auto-name if requested
    if name_a == "-" {
        // Use "COM#" to invoke Ports class installer (better compatibility)
        // This ensures the port appears in "Ports (COM & LPT)" class in Device Manager
        name_a = "COM#".to_string();
    }

    com0com.create_pair(&name_a, &name_b).map_err(to_string_err)
}

/// 移除虚拟端口对
#[tauri::command]
pub async fn remove_virtual_pair(state: State<'_, Mutex<PortSharingManager>>, pair_id: u32) -> Result<(), String> {
    let manager = state.lock().await;
    let com0com = manager.com0com().ok_or("com0com not installed")?;
    com0com.remove_pair(pair_id).map_err(to_string_err)
}

/// 重命名虚拟端口对
#[tauri::command]
pub async fn rename_virtual_pair(
    state: State<'_, Mutex<PortSharingManager>>,
    pair_id: u32, 
    name_a: String, 
    name_b: String
) -> Result<(), String> {
    let manager = state.lock().await;
    let com0com = manager.com0com().ok_or("com0com not installed")?;
    com0com.rename_pair(pair_id, &name_a, &name_b).map_err(to_string_err)
}

/// 获取端口共享状态
#[tauri::command]
pub async fn get_sharing_status(
    state: State<'_, Mutex<PortSharingManager>>
) -> Result<SharingStatus, String> {
    let mut manager = state.lock().await;
    // 尝试刷新状态（检查后端 hub4com 进程）
    let _ = manager.refresh_status(); 
    Ok(manager.get_status())
}

/// 启用端口共享模式
#[tauri::command]
pub async fn start_port_sharing(
    state: State<'_, Mutex<PortSharingManager>>,
    serial_manager: State<'_, Mutex<SerialManager>>,
    physical_port: String,
    virtual_pair_ids: Vec<u32>,
    _baud_rate: Option<u32>
) -> Result<(), String> {
    // 1. Get Virtual Port Name & Update Status (Manager)
    let mut manager = state.lock().await;
    let mut v_port_name = manager.start_sharing_status_only(&physical_port, &virtual_pair_ids)
        .map_err(to_string_err)?;
    
    // Fix for com0com CNC prefixes: Ensure we use UNC path if it's a raw CNC name
    // serialport-rs usually handles this but explicit checks help avoid ambiguity
    if v_port_name.to_uppercase().starts_with("CNC") && !v_port_name.starts_with(r"\\.\") {
        v_port_name = format!(r"\\.\{}", v_port_name);
    }

    log::info!("Command: start_port_sharing. Physical: {}, Virtual: {}", physical_port, v_port_name);

    // 2. Start Bridging inside SerialManager (Spy Mode)
    // We do NOT disconnect the main port. We attach the spy.
    let serial = serial_manager.lock().await;
    
    serial.start_sharing(&physical_port, &v_port_name).map_err(to_string_err)?;
    
    log::info!("Port Sharing Active: {} <-> {} (Spy Mode)", physical_port, v_port_name);
    Ok(())
}

/// 禁用端口共享模式
#[tauri::command]
pub async fn stop_port_sharing(
    state: State<'_, Mutex<PortSharingManager>>,
    serial_manager: State<'_, Mutex<SerialManager>>
) -> Result<(), String> {
    let mut manager = state.lock().await;
    
    if let Some(physical_port) = &manager.get_status().physical_port {
        // 1. Stop Bridging in SerialManager
        {
            let serial = serial_manager.lock().await;
            serial.stop_sharing(physical_port).map_err(to_string_err)?;
        }
    }

    // 2. Update Status
    manager.stop_sharing_status_only().map_err(to_string_err)
}


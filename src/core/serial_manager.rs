use anyhow::{Result, anyhow};
use serialport::SerialPort;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tokio::sync::mpsc;
use log::{info, error};
use std::io::{Read, Write};

#[derive(Clone, Debug)]
pub enum SerialEvent {
    Data { port_name: String, data: Vec<u8> },
    Error { port_name: String, error: String },
}

/// 串口打开参数
#[derive(Debug, Clone)]
pub struct OpenPortParams {
    /// 波特率
    pub baud_rate: u32,
    /// 数据位
    pub data_bits: serialport::DataBits,
    /// 流控
    pub flow_control: serialport::FlowControl,
    /// 校验位
    pub parity: serialport::Parity,
    /// 停止位
    pub stop_bits: serialport::StopBits,
    /// 超时时间
    pub timeout: Duration,
}

impl Default for OpenPortParams {
    fn default() -> Self {
        Self {
            baud_rate: 115200,
            data_bits: serialport::DataBits::Eight,
            flow_control: serialport::FlowControl::None,
            parity: serialport::Parity::None,
            stop_bits: serialport::StopBits::One,
            timeout: Duration::from_millis(100),
        }
    }
}

struct PortContext {
    port: Arc<Mutex<Box<dyn SerialPort>>>,
    should_run: Arc<AtomicBool>,
    // Port sharing fields
    virtual_port: Arc<Mutex<Option<Box<dyn SerialPort>>>>,
    sharing_active: Arc<AtomicBool>,
}

pub struct SerialManager {
    ports: Arc<Mutex<HashMap<String, PortContext>>>,
    tx: Option<mpsc::Sender<SerialEvent>>,
}

impl Default for SerialManager {
    fn default() -> Self {
        Self {
            ports: Arc::new(Mutex::new(HashMap::new())),
            tx: None,
        }
    }
}

impl SerialManager {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    pub fn open(&self, port_name: &str, params: OpenPortParams) -> Result<()> {
        let mut ports_map = self.ports.lock().unwrap();

        if ports_map.contains_key(port_name) {
            return Err(anyhow!("Port {} is already open", port_name));
        }

        let port = serialport::new(port_name, params.baud_rate)
            .data_bits(params.data_bits)
            .flow_control(params.flow_control)
            .parity(params.parity)
            .stop_bits(params.stop_bits)
            .timeout(params.timeout)
            .open()
            .map_err(|e| anyhow!("Failed to open port: {}", e))?;

        let port_clone = port.try_clone().map_err(|e| anyhow!("Failed to clone port: {}", e))?;
        
        let should_run = Arc::new(AtomicBool::new(true));
        let virtual_port = Arc::new(Mutex::new(None));
        let sharing_active = Arc::new(AtomicBool::new(false));

        let context = PortContext {
            port: Arc::new(Mutex::new(port)),
            should_run: should_run.clone(),
            virtual_port: virtual_port.clone(),
            sharing_active: sharing_active.clone(),
        };

        // Insert into map immediately
        ports_map.insert(port_name.to_string(), context);

        // Spawn read thread
        let port_name_owned = port_name.to_string();
        let tx = self.tx.clone();
        
        let should_run_clone = should_run.clone();
        let virtual_port_handle = virtual_port.clone();

        // We use a dedicated thread for each port
        std::thread::spawn(move || {
            let mut buf = [0u8; 4096];
            let mut rx_buffer: Vec<u8> = Vec::with_capacity(4096);
            let mut raw_port = port_clone; 
            
            while should_run_clone.load(Ordering::SeqCst) {
                match raw_port.read(&mut buf) {
                    Ok(n) if n > 0 => {
                        rx_buffer.extend_from_slice(&buf[0..n]);
                        
                        // Prevent buffer from growing too large (latency/memory safeguard)
                        if rx_buffer.len() >= 4096 {
                            let data = rx_buffer.clone();
                            rx_buffer.clear();

                            // Send to UI
                            if let Some(sender) = &tx {
                                let event = SerialEvent::Data {
                                    port_name: port_name_owned.clone(),
                                    data: data.clone(),
                                };
                                if sender.blocking_send(event).is_err() {
                                    break;
                                }
                            }

                            // Forward to Virtual Port (if sharing)
                            if let Ok(mut v_guard) = virtual_port_handle.lock() {
                                if let Some(v_port) = v_guard.as_mut() {
                                    let _ = v_port.write_all(&data);
                                    let _ = v_port.flush();
                                }
                            }
                        }
                    }
                    Ok(_) => {}
                    Err(ref e) if e.kind() == std::io::ErrorKind::TimedOut => {
                            // Timeout: frame break
                            if !rx_buffer.is_empty() {
                            let data = rx_buffer.clone();
                            rx_buffer.clear();

                            if let Some(sender) = &tx {
                                let event = SerialEvent::Data {
                                    port_name: port_name_owned.clone(),
                                    data: data.clone(),
                                };
                                if sender.blocking_send(event).is_err() {
                                    break;
                                }
                            }

                            if let Ok(mut v_guard) = virtual_port_handle.lock() {
                                if let Some(v_port) = v_guard.as_mut() {
                                    let _ = v_port.write_all(&data);
                                    let _ = v_port.flush();
                                }
                            }
                            }
                    },
                    Err(e) => {
                        error!("[{}] Read error: {}", port_name_owned, e);
                        // Send error event?
                        if let Some(sender) = &tx {
                            let _ = sender.blocking_send(SerialEvent::Error {
                                port_name: port_name_owned.clone(),
                                error: e.to_string(),
                            });
                        }
                        break;
                    }
                }
            }
            info!("[{}] Read thread exited", port_name_owned);
        });

        info!("Opened serial port: {} at {}", port_name, params.baud_rate);
        Ok(())
    }

    pub fn set_sender(&mut self, tx: mpsc::Sender<SerialEvent>) {
        self.tx = Some(tx);
    }

    pub fn close(&self, port_name: &str) -> Result<()> {
        let mut ports_map = self.ports.lock().unwrap();
        
        if let Some(context) = ports_map.get(port_name) {
            context.should_run.store(false, Ordering::SeqCst);
            // Wait for thread? For now just signal.

            // Do NOT stop sharing on close? 
            // Actually in multi-port design, if we close the port, the PortContext is dropped.
            // If we want persistent sharing, we need to handle that. 
            // Current existing logic says: "Do NOT stop sharing on close... preserved".
            // But if we remove it from HashMap, it is dropped.
            // So for now, we remove it. If user wants to "close connection but keep sharing config", 
            // that's a different state. But usually "Connect/Disconnect" implies the port hardware is released.
            // If we want persistent sharing, we might need to store sharing config in a separate manager or 
            // re-enable it on re-connect.
            
            // For now, let's stick to simple: Close = Remove.
            // But to be safe with threads, we signal stop.
        }

        if ports_map.remove(port_name).is_some() {
            info!("Closed serial port: {}", port_name);
            Ok(())
        } else {
            Err(anyhow!("Port {} not open", port_name))
        }
    }

    pub async fn write(&self, port_name: &str, data: &[u8]) -> Result<()> {
        let ports_map = self.ports.lock().unwrap();
        
        if let Some(context) = ports_map.get(port_name) {
            let mut guard = context.port.lock().unwrap();
            guard.write_all(data).map_err(|e| anyhow!("Write error: {}", e))?;
            guard.flush().map_err(|e| anyhow!("Flush error: {}", e))?;
            Ok(())
        } else {
            Err(anyhow!("Port {} not open", port_name))
        }
    }

    /// Start sharing just for one specific port
    pub fn start_sharing(&self, physical_port_name: &str, virtual_port_name: &str) -> Result<()> {
        let ports_map = self.ports.lock().unwrap();
        
        let context = ports_map.get(physical_port_name)
            .ok_or_else(|| anyhow!("Physical port {} not connected", physical_port_name))?;

        let v_port = serialport::new(virtual_port_name, 115200)
            .timeout(Duration::from_millis(10))
            .flow_control(serialport::FlowControl::None)
            .open()
            .map_err(|e| anyhow!("Failed to open virtual port {}: {}", virtual_port_name, e))?;

        info!("[{}] Sharing attached: Bridging to {}", physical_port_name, virtual_port_name);

        let mut v_port_for_read = v_port.try_clone()
            .map_err(|e| anyhow!("Failed to clone virtual port: {}", e))?;

        {
            let mut guard = context.virtual_port.lock().unwrap();
            *guard = Some(v_port); 
        }
        context.sharing_active.store(true, Ordering::SeqCst);

        let physical_port_handle = context.port.clone();
        let sharing_flag = context.sharing_active.clone();
        let p_name = physical_port_name.to_string();

        std::thread::spawn(move || {
            let mut buf = [0u8; 1024]; 
            while sharing_flag.load(Ordering::SeqCst) {
                match v_port_for_read.read(&mut buf) {
                    Ok(n) if n > 0 => {
                        if let Ok(mut p_guard) = physical_port_handle.lock() {
                            let _ = p_guard.write_all(&buf[0..n]);
                            let _ = p_guard.flush();
                        }
                    }
                    Ok(_) => {}
                    Err(ref e) if e.kind() == std::io::ErrorKind::TimedOut => {}
                    Err(_) => break,
                }
            }
            info!("[{}] Sharing V->P thread exited", p_name);
        });

        Ok(())
    }

    pub fn stop_sharing(&self, physical_port_name: &str) -> Result<()> {
        let ports_map = self.ports.lock().unwrap();
        
        if let Some(context) = ports_map.get(physical_port_name) {
            context.sharing_active.store(false, Ordering::SeqCst);
            // Wait a bit not easily possible without join handle, but it's fine.
            std::thread::sleep(Duration::from_millis(20));

            let mut guard = context.virtual_port.lock().unwrap();
            *guard = None;
            info!("[{}] Sharing stopped", physical_port_name);
            Ok(())
        } else {
             Err(anyhow!("Port {} not open", physical_port_name))
        }
    }
}

use serde::Serialize;

#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum CameraStage {
    Spec,
    Power,
    HomeInventory,
    SharedInventory,
    Negotiation,
    Transport,
    MediaPacket,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CameraDiagnostic {
    pub stage: CameraStage,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub business_code: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub protocol_id: Option<u8>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppError {
    pub kind: String,
    pub message: String,
    pub retryable: bool,
    #[serde(skip)]
    pub(crate) cloud_business_code: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) camera_diagnostic: Option<CameraDiagnostic>,
}

pub type Result<T> = std::result::Result<T, AppError>;

impl AppError {
    pub fn new(kind: &str, message: impl Into<String>, retryable: bool) -> Self {
        Self {
            kind: kind.into(),
            message: message.into(),
            retryable,
            cloud_business_code: None,
            camera_diagnostic: None,
        }
    }
    pub fn invalid(message: &str) -> Self {
        Self::new("invalidInput", message, false)
    }
    pub fn protocol() -> Self {
        Self::new(
            "protocol",
            "The Xiaomi service returned data in an unknown format. Please try again later.",
            true,
        )
    }
    pub fn auth() -> Self {
        Self::new("authExpired", "Your sign-in has expired. Please scan the QR code to sign in again.", false)
    }
    pub(crate) fn cloud_rejected(code: i64) -> Self {
        let mut error = Self::new("cloud", format!("Xiaomi Cloud request failed (code {code})."), false);
        error.cloud_business_code = Some(code);
        error
    }
    pub fn stale() -> Self {
        Self::new(
            "staleContext",
            "The home or account has changed. Please reopen the device.",
            false,
        )
    }
    pub fn network(error: reqwest::Error) -> Self {
        // reqwest errors may contain URLs with login tokens. Never forward Display/Debug.
        Self::new(
            "network",
            if error.is_timeout() {
                "The request timed out. Check the network and try again."
            } else {
                "Cannot reach the Xiaomi service. Check the network and try again."
            },
            true,
        )
    }
    pub fn device(code: i64) -> Self {
        let (kind, message) = match code {
            -704042011 => ("offline", "The device is offline or cannot be reached right now."),
            -704010000 => ("permissionDenied", "This account is not allowed to do this."),
            -704030003 => ("unsupported", "The device has no such property."),
            -704030013 => ("unsupported", "The device property cannot be read."),
            -704220043 => ("invalidValue", "The device rejected this value."),
            _ => ("deviceError", "The device returned an unusual status; please check the actual result."),
        };
        Self::new(kind, format!("{message} (device code {code})"), false)
    }
}

impl std::fmt::Display for AppError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.message)
    }
}
impl std::error::Error for AppError {}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn network_error_does_not_forward_sensitive_request_url() {
        let error = reqwest::Client::new()
            .get("invalid-url?serviceToken=synthetic-test-secret")
            .build()
            .unwrap_err();
        let view = AppError::network(error);
        let serialized = serde_json::to_string(&view).unwrap();
        assert_eq!(view.kind, "network");
        assert!(view.retryable);
        assert!(!serialized.contains("synthetic-test-secret"));
        assert!(!serialized.contains("serviceToken"));
    }
    #[test]
    fn unknown_device_errors_preserve_code_without_guessing_meaning() {
        let error = AppError::device(-704083036);
        assert_eq!(error.kind, "deviceError");
        assert!(error.message.contains("-704083036"));
    }
}

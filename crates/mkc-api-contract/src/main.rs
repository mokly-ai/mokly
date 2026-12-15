//! Print the OpenAPI document of the Mokly Cloud API to standard output.

use std::io;
use std::process::ExitCode;

use mkc_api_contract::openapi::writer;

fn main() -> ExitCode {
    match writer::write(&mut io::stdout().lock()) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            ExitCode::FAILURE
        }
    }
}

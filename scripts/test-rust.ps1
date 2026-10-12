. "$PSScriptRoot\rust-env.ps1"
cargo test --manifest-path "$PSScriptRoot\..\src-tauri\Cargo.toml" --no-default-features
exit $LASTEXITCODE

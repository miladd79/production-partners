# V6.1 offline recovery
The original 02.2 and final 02.2 patches are alternative full patches, not sequential updates.
The reported errors suggest original 02.2 has already been applied. Do not reverse it or force apply the final patch.
This recovery patch is additive; it supplies a validated offline installer, not another re-encoding command.
Keep the two supplied V6.1 masters in assets/media/hero. With PHP CLI and Python available, run:

    python scripts/install-hero-v61-bundle.py "..\hero-v61-web-assets.zip" --check
    python scripts/install-hero-v61-bundle.py "..\hero-v61-web-assets.zip"

Use the actual path of the downloaded bundle. The installer refuses different master hashes or incompatible configuration. Existing changed delivery files are backed up before replacement. It validates all file hashes and avoids arbitrary ZIP extraction. It is safe to run again. No FFmpeg, FFprobe or internet needed. The old prepare-hero-v61.py is left untouched and need not be run. If PHP isn't on PATH use --php with its executable path. Do not overwrite config/media.php or remove existing changes to other sections. If the config check fails, inspect the actual project before proceeding.

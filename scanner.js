export class Scanner {
    constructor(elementId, onScanSuccess) {
        this.elementId = elementId;
        this.onScanSuccess = onScanSuccess;
        this.html5QrcodeScanner = null;
        this.isScanning = false;
    }

    async start() {
        if (this.isScanning) return;

        // Clear any existing instance first
        if (this.html5QrcodeScanner) {
            try { await this.html5QrcodeScanner.clear(); } catch (e) { }
        }

        this.html5QrcodeScanner = new Html5Qrcode(this.elementId);
        const config = {
            fps: 15,
            qrbox: { width: 250, height: 250 },
            videoConstraints: {
                width: { min: 640, ideal: 1280, max: 1920 },
                height: { min: 480, ideal: 720, max: 1080 },
                facingMode: "environment"
            }
        };

        try {
            await this.html5QrcodeScanner.start(
                { facingMode: "environment" },
                config,
                (decodedText, decodedResult) => {
                    this.onScanSuccess(decodedText);
                },
                (errorMessage) => {
                    // parse error, ignore it.
                }
            );
            this.isScanning = true;
        } catch (err) {
            console.error("Error starting scanner", err);
            // Fallback to user camera if environment fails
            try {
                await this.html5QrcodeScanner.start(
                    { facingMode: "user" },
                    config,
                    (decodedText) => this.onScanSuccess(decodedText),
                    () => { }
                );
                this.isScanning = true;
            } catch (err2) {
                console.error("Fallback failed", err2);
                document.getElementById(this.elementId).innerHTML = `<div style="color:red; padding:20px;">Camera Error: ${err.message || err}</div>`;
            }
        }
    }

    async stop() {
        if (this.html5QrcodeScanner && this.isScanning) {
            try {
                await this.html5QrcodeScanner.stop();
                this.isScanning = false;
            } catch (e) {
                console.warn("Error stopping scanner", e);
            }
            try {
                this.html5QrcodeScanner.clear();
            } catch (e) {
                console.warn("Error clearing scanner", e);
            }
        }
    }
}

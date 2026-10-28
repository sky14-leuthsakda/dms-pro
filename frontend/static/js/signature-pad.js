/**
 * Vector Signature Canvas Pad for DMS Pro
 * Supports Touch & Mouse Drawing, Undo, Clear, Color Switcher, Export Base64 PNG
 */

class SignaturePad {
    constructor(canvasId, options = {}) {
        this.canvas = document.getElementById(canvasId);
        if (!this.canvas) return;

        this.ctx = this.canvas.getContext('2d');
        this.color = options.color || '#000000';
        this.lineWidth = options.lineWidth || 2.5;
        this.isDrawing = false;
        this.points = [];
        this.history = [];

        this.resizeCanvas();
        this.initEvents();
    }

    resizeCanvas() {
        const rect = this.canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        
        this.canvas.width = rect.width * dpr;
        this.canvas.height = rect.height * dpr;
        this.ctx.scale(dpr, dpr);
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
    }

    initEvents() {
        // Mouse Events
        this.canvas.addEventListener('mousedown', (e) => this.startDrawing(e));
        window.addEventListener('mousemove', (e) => this.draw(e));
        window.addEventListener('mouseup', () => this.stopDrawing());

        // Touch Events for Mobile / Tablet
        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            this.startDrawing(touch);
        }, { passive: false });

        window.addEventListener('touchmove', (e) => {
            if (!this.isDrawing) return;
            e.preventDefault();
            const touch = e.touches[0];
            this.draw(touch);
        }, { passive: false });

        window.addEventListener('touchend', () => this.stopDrawing());

        // Resize observer
        window.addEventListener('resize', () => {
            const data = this.toDataURL();
            this.resizeCanvas();
            if (!this.isEmpty()) {
                this.fromDataURL(data);
            }
        });
    }

    getPos(e) {
        const rect = this.canvas.getBoundingClientRect();
        return {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top
        };
    }

    startDrawing(e) {
        this.isDrawing = true;
        const pos = this.getPos(e);
        this.points = [pos];
        this.saveState();

        this.ctx.beginPath();
        this.ctx.fillStyle = this.color;
        this.ctx.arc(pos.x, pos.y, this.lineWidth / 2, 0, Math.PI * 2);
        this.ctx.fill();
    }

    draw(e) {
        if (!this.isDrawing) return;
        const pos = this.getPos(e);
        this.points.push(pos);

        if (this.points.length < 3) {
            const b = this.points[0];
            this.ctx.beginPath();
            this.ctx.strokeStyle = this.color;
            this.ctx.lineWidth = this.lineWidth;
            this.ctx.arc(b.x, b.y, this.lineWidth / 2, 0, Math.PI * 2);
            this.ctx.fill();
            return;
        }

        // Draw smooth quadratic bezier curve
        this.ctx.beginPath();
        this.ctx.strokeStyle = this.color;
        this.ctx.lineWidth = this.lineWidth;
        this.ctx.moveTo(this.points[0].x, this.points[0].y);

        for (let i = 1; i < this.points.length - 2; i++) {
            const xc = (this.points[i].x + this.points[i + 1].x) / 2;
            const yc = (this.points[i].y + this.points[i + 1].y) / 2;
            this.ctx.quadraticCurveTo(this.points[i].x, this.points[i].y, xc, yc);
        }

        const last = this.points.length - 2;
        this.ctx.quadraticCurveTo(
            this.points[last].x,
            this.points[last].y,
            this.points[last + 1].x,
            this.points[last + 1].y
        );
        this.ctx.stroke();
    }

    stopDrawing() {
        if (this.isDrawing) {
            this.isDrawing = false;
            this.points = [];
        }
    }

    saveState() {
        this.history.push(this.canvas.toDataURL());
        if (this.history.length > 20) this.history.shift();
    }

    undo() {
        if (this.history.length === 0) return;
        const previous = this.history.pop();
        const img = new Image();
        img.src = previous;
        img.onload = () => {
            this.clearCanvasOnly();
            this.ctx.drawImage(img, 0, 0, this.canvas.width / (window.devicePixelRatio || 1), this.canvas.height / (window.devicePixelRatio || 1));
        };
    }

    clearCanvasOnly() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    clear() {
        this.clearCanvasOnly();
        this.history = [];
        this.points = [];
    }

    setColor(newColor) {
        this.color = newColor;
    }

    isEmpty() {
        const blank = document.createElement('canvas');
        blank.width = this.canvas.width;
        blank.height = this.canvas.height;
        return this.canvas.toDataURL() === blank.toDataURL();
    }

    toDataURL(format = 'image/png') {
        return this.canvas.toDataURL(format);
    }

    fromDataURL(dataUrl) {
        const img = new Image();
        img.src = dataUrl;
        img.onload = () => {
            this.clear();
            this.ctx.drawImage(img, 0, 0, this.canvas.width / (window.devicePixelRatio || 1), this.canvas.height / (window.devicePixelRatio || 1));
        };
    }
}

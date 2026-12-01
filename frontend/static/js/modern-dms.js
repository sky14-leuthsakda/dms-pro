/**
 * DMS PRO — Modern JavaScript Helpers & Interactive Controls
 */

document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initSidebarCollapse();
    initCommandPalette();
    initBulkSelection();
    initFavoriteStars();
    initDropzone();
    initToastDismissal();
    initPasswordVisibility();
    initLoginForm();
});

/* ==============================================================================
   Theme Management (Light / Dark)
   ============================================================================== */

function initTheme() {
    const savedTheme = localStorage.getItem('dms_theme') || 
        (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    
    setTheme(savedTheme);

    const toggleBtn = document.getElementById('themeToggleBtn');
    if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
            const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
            const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
            setTheme(newTheme);
        });
    }
}

function setTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('dms_theme', theme);

    const icon = document.getElementById('themeIcon');
    if (icon) {
        if (theme === 'dark') {
            icon.className = 'bi bi-sun-fill text-warning';
        } else {
            icon.className = 'bi bi-moon-stars-fill text-primary';
        }
    }
}

/* ==============================================================================
   Sidebar Toggle (Mobile)
   ============================================================================== */

function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    if (sidebar && overlay) {
        sidebar.classList.toggle('show');
        overlay.classList.toggle('show');
    }
}

function initSidebarCollapse() {
    const wrapper = document.querySelector('.app-wrapper');
    const toggle = document.getElementById('sidebarCollapseBtn');
    if (!wrapper || !toggle) return;
    const icon = toggle.querySelector('i');
    const text = toggle.querySelector('.sidebar-collapse-label');

    const setCollapsed = (collapsed) => {
        wrapper.classList.toggle('sidebar-collapsed', collapsed);
        toggle.setAttribute('aria-expanded', String(!collapsed));
        const label = collapsed ? 'ຂະຫຍາຍເມນູຂ້າງ' : 'ຫຍໍ້ເມນູຂ້າງ';
        toggle.setAttribute('aria-label', label);
        if (text) {
            text.textContent = collapsed ? 'ຂະຫຍາຍເມນູ' : 'ຫຍໍ້ເມນູ';
        }
        if (icon) {
            icon.className = `bi ${collapsed ? 'bi-layout-sidebar-inset' : 'bi-layout-sidebar'}`;
        }
    };

    setCollapsed(localStorage.getItem('dms_sidebar_collapsed') === 'true');
    toggle.addEventListener('click', () => {
        const collapsed = !wrapper.classList.contains('sidebar-collapsed');
        setCollapsed(collapsed);
        localStorage.setItem('dms_sidebar_collapsed', String(collapsed));
    });
}

/* ==============================================================================
   Command Palette (Ctrl + K / ⌘ + K)
   ============================================================================== */

function initCommandPalette() {
    const palette = document.getElementById('commandPalette');
    const input = document.getElementById('cmdSearchInput');
    const results = document.getElementById('cmdSearchResults');
    if (!palette || !input) return;

    // Keyboard shortcut
    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            openCommandPalette();
        } else if (e.key === 'Escape' && palette.classList.contains('show')) {
            closeCommandPalette();
        }
    });

    let debounceTimer;
    input.addEventListener('input', () => {
        clearTimeout(debounceTimer);
        const q = input.value.trim();
        if (!q) {
            results.innerHTML = '<p class="text-muted text-center py-4 my-0" style="font-size:13px">ພິມຄຳຄົ້ນຫາເອກະສານ ຫຼື ໝວດໝູ່...</p>';
            return;
        }

        debounceTimer = setTimeout(() => {
            fetch(`/api/quick-search/?q=${encodeURIComponent(q)}`)
                .then(res => res.json())
                .then(data => {
                    let html = '';
                    if (data.documents.length === 0 && data.categories.length === 0) {
                        html = '<p class="text-muted text-center py-4 my-0" style="font-size:13px"><i class="bi bi-search me-1"></i> ບໍ່ພົບຂໍ້ມູນທີ່ກົງກັບຄຳຄົ້ນຫາ</p>';
                    } else {
                        if (data.categories.length > 0) {
                            html += '<div class="sidebar-section-title px-2 pb-1 pt-2">ໝວດໝູ່</div>';
                            data.categories.forEach(cat => {
                                html += `
                                    <a href="${cat.url}" class="cmd-result-item">
                                        <i class="bi ${cat.icon || 'bi-folder2'}" style="color:${cat.color}"></i>
                                        <span class="fw-semibold">${cat.name}</span>
                                        <span class="badge-pill-custom ms-auto" style="background:var(--bg-card-hover)">ໝວດໝູ່</span>
                                    </a>
                                `;
                            });
                        }
                        if (data.documents.length > 0) {
                            html += '<div class="sidebar-section-title px-2 pb-1 pt-3">ເອກະສານ</div>';
                            data.documents.forEach(doc => {
                                html += `
                                    <a href="${doc.url}" class="cmd-result-item">
                                        <i class="bi ${doc.file_icon}"></i>
                                        <div class="flex-grow-1 text-truncate">
                                            <div class="fw-semibold text-truncate">${doc.title}</div>
                                            <small class="text-muted">${doc.category} • ${doc.size}</small>
                                        </div>
                                        <i class="bi bi-arrow-right-short text-muted"></i>
                                    </a>
                                `;
                            });
                        }
                    }
                    results.innerHTML = html;
                })
                .catch(() => {
                    results.innerHTML = '<p class="text-danger text-center py-3 my-0">ເກີດຂໍ້ຜິດພາດໃນການຄົ້ນຫາ</p>';
                });
        }, 200);
    });
}

function openCommandPalette() {
    const palette = document.getElementById('commandPalette');
    const input = document.getElementById('cmdSearchInput');
    if (palette && input) {
        palette.classList.add('show');
        input.value = '';
        input.focus();
    }
}

function closeCommandPalette() {
    const palette = document.getElementById('commandPalette');
    if (palette) {
        palette.classList.remove('show');
    }
}

/* ==============================================================================
   Interactive Fullscreen Preview Modal
   ============================================================================== */

let currentZoom = 100;
let currentRotation = 0;

function openPreview(fileUrl, extension, title) {
    const modal = document.getElementById('previewModal');
    const body = document.getElementById('previewBody');
    const titleEl = document.getElementById('previewTitle');
    const downloadBtn = document.getElementById('previewDownloadBtn');

    if (!modal || !body || !titleEl) return;

    titleEl.textContent = title;
    currentZoom = 100;
    currentRotation = 0;

    if (downloadBtn) {
        downloadBtn.href = fileUrl + '?download=1';
    }

    if (extension === '.pdf') {
        body.innerHTML = `
            <iframe src="${fileUrl}" style="width:100%;height:80vh;border:none;border-radius:12px"></iframe>
        `;
    } else if (['.jpg', '.jpeg', '.png'].includes(extension)) {
        body.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:center;height:80vh;overflow:auto;width:100%">
                <img id="previewImage" src="${fileUrl}" style="max-width:95%;max-height:95%;object-fit:contain;transition:transform 0.2s ease">
            </div>
        `;
    } else if (extension === '.txt') {
        fetch(fileUrl)
            .then(res => res.text())
            .then(text => {
                body.innerHTML = `
                    <div style="padding:24px;background:var(--bg-base);border-radius:12px;width:100%;height:80vh;overflow:auto;font-family:monospace;font-size:13px;white-space:pre-wrap;color:var(--text-primary)">
                        ${escapeHtml(text)}
                    </div>
                `;
            });
    } else {
        body.innerHTML = `
            <div class="text-center py-5">
                <i class="bi bi-file-earmark-lock text-muted" style="font-size:56px"></i>
                <h5 class="mt-3">ບໍ່ສາມາດສະແດງຕົວຢ່າງໄຟລ໌ປະເພດນີ້ໄດ້ໂດຍກົງ</h5>
                <p class="text-muted" style="font-size:13px">ກະລຸນາດາວໂຫຼດໄຟລ໌ເພື່ອເປີດດ້ວຍໂປຣແກຣມໃນເຄື່ອງຂອງທ່ານ</p>
                <a href="${fileUrl}?download=1" class="btn-primary-gradient mt-2">
                    <i class="bi bi-download"></i> ດາວໂຫຼດໄຟລ໌
                </a>
            </div>
        `;
    }

    modal.style.display = 'flex';
}

function closePreview() {
    const modal = document.getElementById('previewModal');
    if (modal) {
        modal.style.display = 'none';
        const body = document.getElementById('previewBody');
        if (body) body.innerHTML = '';
    }
}

function zoomImage(delta) {
    const img = document.getElementById('previewImage');
    if (!img) return;
    currentZoom = Math.max(30, Math.min(300, currentZoom + delta));
    applyImageTransform();
}

function rotateImage() {
    const img = document.getElementById('previewImage');
    if (!img) return;
    currentRotation = (currentRotation + 90) % 360;
    applyImageTransform();
}

function applyImageTransform() {
    const img = document.getElementById('previewImage');
    if (img) {
        img.style.transform = `scale(${currentZoom / 100}) rotate(${currentRotation}deg)`;
    }
}

function escapeHtml(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

/* ==============================================================================
   Bulk Selection Manager
   ============================================================================== */

function initBulkSelection() {
    const selectAllCheckbox = document.getElementById('selectAllDocs');
    const docCheckboxes = document.querySelectorAll('.doc-checkbox');
    const bulkActionBar = document.getElementById('bulkActionBar');
    const selectedCountSpan = document.getElementById('selectedCount');

    if (!docCheckboxes.length) return;

    function updateBulkState() {
        const selected = document.querySelectorAll('.doc-checkbox:checked');
        const count = selected.length;

        if (selectedCountSpan) selectedCountSpan.textContent = count;

        if (bulkActionBar) {
            if (count > 0) {
                bulkActionBar.style.display = 'flex';
            } else {
                bulkActionBar.style.display = 'none';
            }
        }

        if (selectAllCheckbox) {
            selectAllCheckbox.checked = (count > 0 && count === docCheckboxes.length);
            selectAllCheckbox.indeterminate = (count > 0 && count < docCheckboxes.length);
        }
    }

    if (selectAllCheckbox) {
        selectAllCheckbox.addEventListener('change', () => {
            docCheckboxes.forEach(cb => cb.checked = selectAllCheckbox.checked);
            updateBulkState();
        });
    }

    docCheckboxes.forEach(cb => {
        cb.addEventListener('change', updateBulkState);
    });
}

/* ==============================================================================
   Favorite (Star) Toggle AJAX
   ============================================================================== */

function initFavoriteStars() {
    document.querySelectorAll('.btn-star-ajax').forEach(btn => {
        btn.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();

            const docId = this.getAttribute('data-id');
            const icon = this.querySelector('i');
            const csrfToken = getCsrfToken();

            fetch(`/favorite/${docId}/`, {
                method: 'POST',
                headers: {
                    'X-CSRFToken': csrfToken,
                    'Content-Type': 'application/json'
                }
            })
            .then(res => res.json())
            .then(data => {
                if (data.status === 'ok') {
                    if (data.favorited) {
                        this.classList.add('favorited');
                        if (icon) icon.className = 'bi bi-star-fill text-warning';
                        showToast('ຕິດດາວເອກະສານສຳເລັດ', 'success');
                    } else {
                        this.classList.remove('favorited');
                        if (icon) icon.className = 'bi bi-star';
                        showToast('ຍົກເລີກຕິດດາວສຳເລັດ', 'info');
                    }

                    // Update Tab Badge if present
                    const badge = document.getElementById('favCountBadge');
                    if (badge) badge.textContent = data.total_favorites;
                }
            })
            .catch(() => {
                showToast('ເກີດຂໍ້ຜິດພາດໃນການຕິດດາວ', 'danger');
            });
        });
    });
}

function getCsrfToken() {
    const cookie = document.cookie.split('; ').find(row => row.startsWith('csrftoken='));
    return cookie ? cookie.split('=')[1] : '';
}

/* ==============================================================================
   Drag & Drop File Upload Handler
   ============================================================================== */

function initDropzone() {
    const dropzone = document.getElementById('modernDropzone');
    const fileInput = document.getElementById('fileUploadInput');
    const filePreview = document.getElementById('selectedFilePreview');
    const fileNameEl = document.getElementById('selectedFileName');
    const fileSizeEl = document.getElementById('selectedFileSize');

    if (!dropzone || !fileInput) return;

    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropzone.addEventListener(eventName, preventDefaults, false);
    });

    function preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }

    ['dragenter', 'dragover'].forEach(eventName => {
        dropzone.addEventListener(eventName, () => dropzone.classList.add('dragover'), false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropzone.addEventListener(eventName, () => dropzone.classList.remove('dragover'), false);
    });

    dropzone.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        const files = dt.files;
        if (files.length > 0) {
            fileInput.files = files;
            displayFileInfo(files[0]);
        }
    });

    fileInput.addEventListener('change', () => {
        if (fileInput.files.length > 0) {
            displayFileInfo(fileInput.files[0]);
        }
    });

    function displayFileInfo(file) {
        if (!filePreview || !fileNameEl || !fileSizeEl) return;
        fileNameEl.textContent = file.name;
        
        let sizeStr = '';
        if (file.size < 1024 * 1024) {
            sizeStr = (file.size / 1024).toFixed(1) + ' KB';
        } else {
            sizeStr = (file.size / (1024 * 1024)).toFixed(2) + ' MB';
        }
        fileSizeEl.textContent = sizeStr;
        filePreview.style.display = 'flex';
    }
}

/* ==============================================================================
   Toast Notification System
   ============================================================================== */

function showToast(message, type = 'info') {
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container-custom';
        container.setAttribute('aria-live', 'polite');
        container.setAttribute('aria-relevant', 'additions');
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    const toastType = type === 'danger' || type === 'error'
        ? 'error'
        : (type === 'success' || type === 'warning' ? type : 'info');
    toast.className = `toast-custom toast-${toastType}`;
    toast.setAttribute('role', toastType === 'error' ? 'alert' : 'status');
    
    let iconHtml = '<i class="bi bi-info-circle text-primary fs-5"></i>';
    if (type === 'success') iconHtml = '<i class="bi bi-check-circle-fill text-success fs-5"></i>';
    if (type === 'danger' || type === 'error') iconHtml = '<i class="bi bi-exclamation-triangle-fill text-danger fs-5"></i>';
    if (type === 'warning') iconHtml = '<i class="bi bi-exclamation-circle-fill text-warning fs-5"></i>';

    toast.innerHTML = `
        ${iconHtml}
        <div class="flex-grow-1">${message}</div>
        <button type="button" class="toast-dismiss" data-toast-dismiss aria-label="ປິດ"><i class="bi bi-x-lg" aria-hidden="true"></i></button>
    `;

    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(10px)';
        toast.style.transition = 'all 0.3s ease';
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

function initToastDismissal() {
    document.addEventListener('click', (event) => {
        if (!(event.target instanceof Element)) return;
        const dismissButton = event.target.closest('[data-toast-dismiss]');
        if (!dismissButton) return;
        const toast = dismissButton.closest('.toast-custom');
        if (toast) toast.remove();
    });
}

function initPasswordVisibility() {
    document.querySelectorAll('[data-toggle-password]').forEach((toggle) => {
        const input = document.getElementById(toggle.getAttribute('aria-controls'));
        const icon = toggle.querySelector('i');
        if (!input || !icon) return;

        toggle.addEventListener('click', () => {
            const shouldShow = input.type === 'password';
            input.type = shouldShow ? 'text' : 'password';
            toggle.setAttribute('aria-pressed', String(shouldShow));
            toggle.setAttribute('aria-label', shouldShow ? 'ເຊື່ອງລະຫັດຜ່ານ' : 'ສະແດງລະຫັດຜ່ານ');
            icon.className = shouldShow ? 'bi bi-eye-slash' : 'bi bi-eye';
        });
    });
}

function initLoginForm() {
    const form = document.querySelector('.login-form');
    if (!form) return;

    const submitButton = form.querySelector('[type="submit"]');
    const submitLabel = form.querySelector('[data-login-submit-label]');
    const submitSpinner = form.querySelector('[data-login-spinner]');
    const submitIcon = form.querySelector('[data-login-submit-icon]');
    const serverError = document.getElementById('login-server-error');
    const serverErrorText = document.getElementById('login-server-error-text');
    const attemptsNote = document.getElementById('login-attempts-note');
    const attemptsNoteText = document.getElementById('login-attempts-note-text');
    const defaultSubmitLabel = submitLabel ? submitLabel.textContent.trim() : '';
    let isSubmitting = false;

    function setLoading(isLoading) {
        if (submitButton) {
            submitButton.disabled = isLoading;
            submitButton.setAttribute('aria-busy', String(isLoading));
        }
        if (submitLabel) {
            submitLabel.textContent = isLoading ? 'ກຳລັງກວດສອບ...' : defaultSubmitLabel;
        }
        if (submitSpinner) submitSpinner.hidden = !isLoading;
        if (submitIcon) submitIcon.hidden = isLoading;
    }

    function clearFeedback() {
        if (serverError) {
            serverError.hidden = true;
            if (serverErrorText) serverErrorText.textContent = '';
        }
        if (attemptsNote) {
            attemptsNote.hidden = true;
            if (attemptsNoteText) attemptsNoteText.textContent = '';
        }
        form.querySelectorAll('[data-login-credential]').forEach((input) => {
            input.removeAttribute('aria-invalid');
            input.removeAttribute('aria-describedby');
        });
        form.querySelectorAll('[data-credential-error]').forEach((error) => {
            error.hidden = true;
            error.textContent = '';
        });
    }

    function showServerError(message) {
        if (!serverError || !serverErrorText) return;
        serverErrorText.textContent = message;
        serverError.hidden = false;
    }

    function showCredentialError(message, attemptsRemaining) {
        form.querySelectorAll('[data-login-credential]').forEach((input) => {
            input.setAttribute('aria-invalid', 'true');
            input.setAttribute('aria-describedby', `${input.id}-error`);
        });
        form.querySelectorAll('[data-credential-error]').forEach((error) => {
            error.textContent = message;
            error.hidden = false;
        });
        if (attemptsNote && attemptsNoteText && attemptsRemaining) {
            attemptsNoteText.textContent = attemptsRemaining;
            attemptsNote.hidden = false;
        }
    }

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (isSubmitting) return;
        isSubmitting = true;
        clearFeedback();
        setLoading(true);

        try {
            const response = await fetch(form.action || window.location.href, {
                method: 'POST',
                body: new FormData(form),
                headers: {
                    'Accept': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
            });
            const result = await response.json();

            if (response.ok && result.redirect_url) {
                window.location.assign(result.redirect_url);
                return;
            }
            if (result.credential_error) {
                showCredentialError(result.credential_error, result.attempts_remaining);
            } else if (result.error) {
                showServerError(result.error);
            } else {
                showServerError('ລະບົບບໍ່ສາມາດປະມວນຜົນການເຂົ້າລະບົບໄດ້');
            }
        } catch {
            showServerError('ບໍ່ສາມາດເຊື່ອມຕໍ່ໄດ້ — ກະລຸນາກວດສອບເຄືອຂ່າຍ ແລະ ລອງໃໝ່');
        } finally {
            setLoading(false);
            isSubmitting = false;
        }
    });
}

function copyToClipboard(text, message = 'ຄັດລອກລິ້ງສຳເລັດແລ້ວ!') {
    navigator.clipboard.writeText(text).then(() => {
        showToast(message, 'success');
    }).catch(() => {
        showToast('ບໍ່ສາມາດຄັດລອກໄດ້', 'danger');
    });
}

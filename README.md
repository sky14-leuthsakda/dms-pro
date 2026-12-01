# DMS Pro — ລະບົບຈັດການເອກະສານອົງກອນລະດັບ Enterprise

ລະບົບຈັດການເອກະສານ (Modern Enterprise Document Management System) ພັດທະນາດ້ວຍ **Django 5.2**, **PostgreSQL**, ແລະ **Modern Glassmorphism UI Design System** ທີ່ຮອງຮັບພາສາລາວສົມບູນແບບ.

---

## ✨ ຈຸດເດັ່ນ ແລະ Features ຫຼັກ

### 🎨 1. Modern & Responsive UI/UX
- **Dark Mode / Light Mode**: ສະຫຼັບໂໝດມືດ / ໂໝດແຈ້ງ ພ້ອມບັນທຶກຄ່າໃນ LocalStorage ອັດຕະໂນມັດ.
- **Lao Typography**: ຮອງຮັບຟອນ **Noto Sans Lao** + **Plus Jakarta Sans** ເຮັດໃຫ້ການອ່ານພາສາລາວຄົມຊັດ ແລະ ສວຍງາມ.
- **Grid View & Table List View**: ສະຫຼັບການສະແດງຜົນລະຫວ່າງແບບ Card Grid ແລະ Data Table.
- **Command Palette (Ctrl + K / ⌘ + K)**: ປຸ່ມລັດຄົ້ນຫາເອກະສານ, ໝວດໝູ່ ແລະ ແທັກທົ່ວລະບົບແບບ Instant.
- **Interactive Fullscreen Preview**: ເບິ່ງຕົວຢ່າງ PDF, ຮູບພາບ (Zoom/Rotate), ແລະ Text ໄດ້ທັນທີ.
- **Drag & Drop Upload Zone**: ອັບໂຫຼດເອກະສານແບບລາກວາງ ພ້ອມສະແດງຂະໜາດ, ໄອຄອນ ແລະ ຊື່ໄຟລ໌ແບບ Real-time.

### 📁 2. Advanced Document Management
- **Workflow & Status**: ສະຖານະເອກະສານ (ຮ່າງ / Draft, ກຳລັງກວດສອບ / Review, ອະນຸມັດ / Approved, ເກັບໄວ້ / Archived).
- **Classification Level**: ລະດັບຄວາມລັບ (Public, Internal, Confidential, Restricted).
- **Tags System**: ຕິດ Tag ຫຼາຍອັນໃຫ້ເອກະສານເພື່ອການຄົ້ນຫາ ແລະ ກອງຂໍ້ມູນທີ່ວ່ອງໄວ.
- **Starred / Favorites (⭐)**: ຕິດດາວເອກະສານສຳຄັນໄວ້ເບິ່ງດ່ວນ.
- **Recycle Bin (Soft Delete & Restore)**: ລະບົບຖັງຂີ້ເຫຍື້ອ ປ້ອງກັນການລົບຜິດພາດ ສາມາດກູ້ຄືນ ຫຼື ລົບຖາວອນໄດ້.
- **Bulk Actions**: ເລືອກຫຼາຍເອກະສານເພື່ອດາວໂຫຼດພ້ອມກັນເປັນໄຟລ໌ `.ZIP`, ຍ້າຍໄປຖັງຂີ້ເຫຍື້ອ ຫຼື ປ່ຽນໝວດໝູ່.
- **Version Control**: ເກັບປະຫວັດສະບັບເກົ່າຂອງເອກະສານທຸກຄັ້ງທີ່ມີການອັບໂຫຼດໄຟລ໌ໃໝ່ທັບ.
- **Document Sharing**: ສ້າງລິ້ງ Share ສາທາລະນະ ພ້ອມກຳນົດວັນໝົດອາຍຸ ແລະ ສິດດາວໂຫຼດ.
- **Internal Comments**: ລະບົບບັນທຶກຂໍ້ຄວາມ / ຄຳເຫັນພາຍໃນເອກະສານ.

### 🏷️ 3. Category & Tag Management in UI
- ສ້າງ, ແກ້ໄຂ, ລົບ ໝວດໝູ່ ແລະ ແທັກໄດ້ໂດຍກົງຈາກໜ້າເວັບ ພ້ອມ Color Picker ແລະ Icon Selector.

### 📊 4. Real-time Analytics Dashboard
- 4 KPI Stat Cards (ເອກະສານທັງໝົດ, ພື້ນທີ່ຈັດເກັບທີ່ໃຊ້, ຈຳນວນຜູ້ໃຊ້, ໝວດໝູ່).
- Storage Quota Progress Bar.
- Monthly Upload Trend Chart (Area Chart).
- File Type Distribution (Doughnut Chart).
- Recent Activity Timeline.

### 🛡️ 5. Security & Audit Trail
- **End-to-End File Encryption**: ເຂົ້າລະຫັດໄຟລ໌ທັງໝົດໃນ Disk ດ້ວຍ **Cryptography Fernet 256-bit**.
- **Two-Factor Authentication (2FA)**: ຮອງຮັບ Google Authenticator / Microsoft Authenticator ຜ່ານ QR Code.
- **Rate Limiting**: ປ້ອງກັນ Brute-Force Attack ດ້ວຍການລັອກບັນຊີອັດຕະໂນມັດເມື່ອ Login ຜິດ 5 ຄັ້ງ.
- **Comprehensive Audit Log**: ບັນທຶກທຸກການກະທຳ (Login, Logout, Upload, Edit, Delete, Restore, Download, Share, Comment) ພ້ອມ IP Address ແລະ ສາມາດ **Export ເປັນ CSV (Excel)**.

---

## 🛠️ Tech Stack

- **Backend:** Python 3.12+, Django 5.2, PostgreSQL
- **Security:** Cryptography (Fernet AES-128-CBC/HMAC-SHA256), PyOTP, python-dotenv
- **Frontend:** Django Templates, Vanilla CSS Design System, Lexend + Noto Sans Lao, Bootstrap 5.3 Icons, Chart.js 4
- **PDF & File Processing:** pypdf, Pillow, qrcode

---

## 🚀 ວິທີຕິດຕັ້ງ ແລະ ເລີ່ມຕົ້ນໃຊ້ງານ

1. **Clone repository:**
   ```bash
   git clone <your-repo-url>
   cd DMS-PRO
   ```

2. **ຕິດຕັ້ງ virtual environment ແລະ packages:**
   ```bash
   cd backend
   python -m venv venv
   .\venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```

3. **ຕັ້ງຄ່າ Environment Variables (`backend/.env`):**
   ```env
   SECRET_KEY=your-django-secret-key
   DEBUG=True
   ALLOWED_HOSTS=127.0.0.1,localhost
   DB_NAME=docms_db
   DB_USER=postgres
   DB_PASSWORD=your-password
   DB_HOST=localhost
   DB_PORT=5432
   FILE_ENCRYPTION_KEY=your-fernet-key
   ```

4. **Migrate Database:**
   ```bash
   python manage.py migrate
   ```

5. **ສ້າງ Superuser (ຖ້າຕ້ອງການ):**
   ```bash
   python manage.py createsuperuser
   ```

6. **Run Server:**
   ```bash
   python manage.py runserver
   ```
   ເປີດ Browser ໄປທີ່: `http://127.0.0.1:8000/`
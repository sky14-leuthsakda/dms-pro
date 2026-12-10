# DMS PRO — ແຜນຮຽນຮູ້ ແລະ ພັດທະນາ

ແຜນນີ້ແບ່ງວຽກເປັນຂັ້ນສັ້ນໆ. ເປົ້າໝາຍຄືເຂົ້າໃຈລະບົບປັດຈຸບັນກ່ອນ, ປັບປຸງເວັບຢ່າງປອດໄພ, ແລ້ວຈຶ່ງສ້າງ API ແລະ Expo mobile app ເປັນລຳດັບ.

## ຄຳສັບທີ່ຄວນຮູ້

- **WSGI**: ມາດຕະຖານທາງເຊື່ອມລະຫວ່າງ Python web server ກັບ Django application.
- **Gunicorn**: web server ທີ່ເອີ້ນ Django ຜ່ານ WSGI ໃນການ deploy; ບໍ່ແມ່ນ Django ແລະບໍ່ແມ່ນ database.
- **`start.sh`**: shell script ສຳລັບ startup. ໃນ project ນີ້ມັນ migrate database, ເກັບ static files, ແລ້ວເປີດ Gunicorn.
- **Vanilla JavaScript**: JavaScript ທົ່ວໄປທີ່ບໍ່ອາໄສ framework ເຊັ່ນ React ຫຼື Vue.
- **Plus Jakarta Sans**: ຊື່ຟອນທີ່ໃຊ້ສະແດງຂໍ້ຄວາມ; ບໍ່ແມ່ນ framework ຫຼື library.
- **SQLite**: database ແບບໄຟລ໌, ບໍ່ຕ້ອງເປີດ database server. Project ນີ້ໃຊ້ SQLite ເມື່ອບໍ່ໄດ້ຕັ້ງ `DATABASE_URL` ຫຼື `DB_NAME`; ໃຊ້ຮຽນຮູ້ ແລະ local development ໄດ້. ສຳລັບ production ຫຼາຍຜູ້ໃຊ້ ຄວນທົບທວນການໃຊ້ PostgreSQL ແລະການເກັບ media files ແຍກຕ່າງຫາກ.

## ຂັ້ນ 0 — ຕັ້ງຕົ້ນ ແລະ ຮູ້ຈັກ project

**ເປົ້າໝາຍ:** ສາມາດເປີດລະບົບໃນເຄື່ອງ ແລະ ຮູ້ວ່າໂຄດສ່ວນໃດຮັບຜິດຊອບຫຍັງ.

- ກວດ Python ແລະ dependencies ຕາມ `backend/requirements.txt`.
- ເລີ່ມແບບ local ດ້ວຍ SQLite ກ່ອນ; ທົດສອບ migration ແລະເປີດ Django development server.
- ໄລ່ອ່ານຕາມເສັ້ນທາງ: `backend/core/urls.py` → app `urls.py` → view → service/selector → model → template.
- ຮູ້ຈັກ feature ຫຼັກ: login/2FA, ຈັດການເອກະສານ, category/tag, version, share, signature ແລະ audit log.
- ອ່ານ tests ແລະລອງໃຊ້ workflow ຫຼັກກ່ອນປ່ຽນໂຄດ.

**ເກນສຳເລັດ:** ສາມາດແກ້ໄຂ feature ໜຶ່ງແບບປອດໄພ ແລະຮູ້ວ່າຄວນເພີ່ມ test ຢູ່ໃສ.

## ຂັ້ນ 1 — ຈັດລະບຽບພື້ນຖານ ແລະ ຄວາມສະໝ່ຳສະເໝີ

- ກວດແລະຕົກລົງ Python version ໃຫ້ກົງກັນລະຫວ່າງ README, Dockerfile ແລະ Render.
- ກວດ/ແກ້ Docker Compose `build` configuration ແລ້ວທົດລອງ build ຈິງ.
- ກວດວ່າ migration, static files, media files ແລະ environment variables ເຮັດວຽກໃນ local/deploy ແນວໃດ.
- ຮັກສາ regression tests ສຳລັບ login, upload, download, permission ແລະ file encryption.

**ເກນສຳເລັດ:** ຄຳສັ່ງເລີ່ມ project ແລະ Docker config ມີຂັ້ນຕອນທີ່ກວດຊ້ຳໄດ້.

## ຂັ້ນ 2 — ປັບປຸງ web frontend ແບບເປັນສ່ວນ

- ລະບຸຜູ້ໃຊ້ຫຼັກ ແລະ workflow ທີ່ຕ້ອງປັບກ່ອນ (ເຊັ່ນ ຄົ້ນຫາ, ເບິ່ງ, ອັບໂຫຼດ).
- ເລີ່ມຈາກໜ້າ document list ແລະ detail; ແບ່ງວຽກເປັນ navigation, search/filter, ຟອມ ແລະ responsive layout.
- ປັບ CSS ຮ່ວມໃນ `frontend/static/css/modern-dms.css`; ປ່ຽນ JavaScript ທີລະ interaction ໃນ `frontend/static/js/modern-dms.js`.
- ກວດຂະໜາດຈໍ, keyboard access, Lao text, loading/empty/error states ແລະການໃຊ້ງານຈິງ.

**ເກນສຳເລັດ:** ແຕ່ລະໜ້າປັບແລ້ວບໍ່ເສຍ workflow ຫຼື permission ເກົ່າ.

### ບັນທຶກວຽກ UI — 2026-12-01

- ປັບປຸ່ມຫຍໍ້ sidebar ໃຫ້ມີໄອຄອນພ້ອມຊື່ໃນສະຖານະຂະຫຍາຍ, ແລະເຫຼືອໄອຄອນຢ່າງດຽວເມື່ອ sidebar ຖືກຫຍໍ້.
- ຈັດໄລຍະຫ່າງ navbar ສຳລັບມືຖື ແລະຈັດ Avatar ໄວ້ຂອບຂວາ; ໃນຈໍແຄບຊ່ອນຂໍ້ຄວາມຄົ້ນຫາແຕ່ຍັງຄົງປຸ່ມໄອຄອນ.
- ກວດການຈັດວາງ desktop ແລະ mobile ທີ່ 440px, 375px ແລະ 320px; ບໍ່ພົບການລົ້ນຂອບ ຫຼືການຊ້ອນກັນຂອງ navbar.

### ບັນທຶກວຽກ Dashboard — 2026-12-02

- ເພີ່ມສິດ Manager ສຳລັບ Dashboard, ຈັດການ redirect ຫຼັງ login/2FA ຕາມບົດບາດ, ແລະຈຳກັດ dashboard/API ໄວ້ສຳລັບ Admin, Superuser ແລະ Manager.
- ເພີ່ມ API ພາຍໃນເພື່ອໃຫ້ Dashboard ອັບເດດ KPI, ກາຟ ແລະລາຍການລ່າສຸດທຸກ 30 ວິນາທີໂດຍບໍ່ reload.
- ປັບ UI ໃຫ້ໃຊ້ Bootstrap cards ແລະ Bootstrap Icons ທີ່ມີຢູ່, ເພີ່ມວັນທີ/ເວລາວຽງຈັນ ແລະປະຕິທິນສະແດງວັນປັດຈຸບັນ.
- ແກ້ການນັບແນວໂນ້ມລາຍເດືອນໃຫ້ໃຊ້ເດືອນຕາມເຂດເວລາວຽງຈັນ ແລະບໍ່ນັບເອກະສານທີ່ລຶບແລ້ວ.

### ປັບຮູບແບບ Dashboard ແລະ Profile — 2026-12-02

- ຖອດໂມງ ແລະປະຕິທິນອອກ; ຈັດກາຟສອງກາດເປັນສອງຖັນເທົ່າກັນ ພ້ອມຄວາມສູງທີ່ກະທັດຮັດ.
- ຖອດປຸ່ມ, ສະຄຣິບ ແລະສີສຳລັບໂໝດມືດ; ຮັກສາໂຄງສ້າງ Django Templates, Bootstrap ແລະ Chart.js.
- ເພີ່ມຮູບປະຈຳຕົວຂອງ Profile ພ້ອມການກວດໄຟລ໌ຮູບ/ຂະໜາດ ແລະ migration ໃໝ່.
- ເພີ່ມຊື່ username ໃນຂໍ້ຄວາມທັກທາຍຫຼັງ login ສຳເລັດສຳລັບທຸກ role ໂດຍບໍ່ປ່ຽນສິດເຂົ້າເຖິງ Dashboard.

## ຂັ້ນ 3 — ອອກແບບ API ສຳລັບ mobile

**ຢ່າເລີ່ມຂຽນ app mobile ກ່ອນ API ແລະ authentication ຈະຊັດເຈນ.**

- ເລືອກວິທີສ້າງ API (ຂໍ້ແນະນຳ: ປະເມີນ Django REST Framework) ແລະກຳນົດ API version, ເຊັ່ນ `/api/v1/`.
- ກຳນົດ authentication ສຳລັບ mobile, token ໝົດອາຍຸ/ຖອນຄືນ, role/permission ແລະການຮອງຮັບ 2FA.
- ກຳນົດ JSON schema, pagination, validation/error format, upload/download ແລະສິດເຂົ້າເຖິງໄຟລ໌.
- ເລີ່ມດ້ວຍ read-only endpoints ສຳລັບ document list/detail; ຂຽນ API tests ກວດ authentication ແລະ authorization.
- ບັນທຶກ API contract ໃຫ້ທັງ web backend ແລະ Expo app ອ້າງອີງໄດ້.

**ເກນສຳເລັດ:** API ມີ tests ແລະ contract ທີ່ mobile ສາມາດໃຊ້ໄດ້ ໂດຍບໍ່ພຶ່ງ HTML template.

## ຂັ້ນ 4 — ສ້າງ Expo mobile app ເປັນ MVP

- ສ້າງ Expo project ແຍກໂຟນເດີ (ຕົວຢ່າງ `mobile/`) ແລະໃຊ້ TypeScript.
- ຕັ້ງ navigation, config ສຳລັບ API URL ແລະ API client ຕາມ contract ຂັ້ນ 3.
- ຈັດການ sign-in/sign-out ແລະເກັບ token ໃນ secure storage; ຫ້າມ hard-code secrets.
- ສ້າງ vertical slice ທີລະອັນ: login → document list/search → detail → download/preview → upload.
- ຕໍ່ມາຈຶ່ງເພີ່ມ category/tag, favorites, comments, versions ແລະ signatures ຕາມຄວາມຈຳເປັນ.

**ເກນສຳເລັດ:** ຜູ້ໃຊ້ສາມາດ sign in ແລະເຮັດ workflow ເອກະສານພື້ນຖານຜ່ານ API ໄດ້ຈາກ mobile.

## ຂັ້ນ 5 — ທົດສອບ, staging ແລະ ເປີດໃຊ້

- ທົດສອບ Django, API, mobile API client ແລະ workflow ສຳຄັນຮ່ວມກັນ.
- ກວດ permissions, ໄຟລ໌ລັບ, token, secrets, database backup ແລະ media storage ກ່ອນ production.
- ປ່ອຍໃຊ້ໃນ staging ກ່ອນ, ເກັບບັນຫາຈາກຜູ້ໃຊ້ ແລ້ວຄ່ອຍປ່ອຍຂັ້ນຕໍ່ໄປ.
- ອັບເດດ README, API contract ແລະວິທີ run/test ເມື່ອ workflow ປ່ຽນ.

## ແບ່ງວຽກໃຫ້ AI Agent ເຮັດແບບບໍ່ໜັກ

1. ໜຶ່ງ task ຄວນມີເປົ້າໝາຍດຽວ, ເຊັ່ນ “ປັບ document list ໃນມືຖືໃຫ້ອ່ານງ່າຍ” ບໍ່ແມ່ນ “ປັບທັງ project”.
2. ບອກໄຟລ໌/ສ່ວນທີ່ຢູ່ໃນ scope, ພຶດຕິກຳປັດຈຸບັນ, ຜົນທີ່ຄາດຫວັງ ແລະ acceptance criteria.
3. ໃຫ້ agent ອ່ານໂຄດ/ລາຍງານກ່ອນແກ້; ໃຫ້ມັນປ່ຽນສະເພາະສ່ວນຈຳເປັນ.
4. ຂໍໃຫ້ລັນ test ທີ່ກົງກັບ task ແລະລາຍງານໄຟລ໌ທີ່ປ່ຽນ.
5. ທົບທວນ diff ແລະທົດລອງຜົນກ່ອນເລີ່ມ task ຕໍ່ໄປ.

### ຕົວຢ່າງ task ຂະໜາດນ້ອຍ

> ສຳຫຼວດໜ້າ document list ໃນ mobile width ແລະສະເໜີບັນຫາກ່ອນ. ຫຼັງຈາກນັ້ນປັບສະເພາະ CSS ທີ່ຈຳເປັນໃນ `modern-dms.css`; ຢ່າປ່ຽນ backend ຫຼື URL. ກວດວ່າ desktop ແລະ mobile ຍັງໃຊ້ grid/list switch ໄດ້ ແລະລາຍງານວິທີທົດສອບ.
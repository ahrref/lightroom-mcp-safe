# دليل التثبيت والربط (Windows)

## المتطلبات
- Lightroom Classic 15 أو 16.
- Node.js 20 أو أحدث من https://nodejs.org (افتح نافذة PowerShell جديدة بعد تثبيته).
- Claude Desktop.

## الخطوات
1. نزّل ملف `lightroom-mcp-safe-v1.0.9.zip` من صفحة Releases في المستودع، وفك ضغطه في أي مكان (مثل مجلد التنزيلات).
2. افتح PowerShell داخل المجلد الذي فككت الضغط فيه، وشغّل:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\windows\install.ps1 -Media "D:\Photos" -Output "D:\Exports"
   ```
   - `-Media`: المجلد الذي يمكن الاستيراد منه، ويمكن تكراره لأكثر من مجلد.
   - `-Output`: المجلد الذي يُصدَّر إليه.
   - إن لم تحددهما يُنشأ `Pictures\Lightroom-MCP\import` و`Pictures\Lightroom-MCP\export`.
3. يفعل المثبّت تلقائيًا ما يلي:
   - ينسخ الخادم إلى `Documents\Lightroom MCP Safe\app`، فيمكنك حذف ملف الـ zip بعدها.
   - ينشئ المجلد الخاص `%APPDATA%\lr-mcp-safe`، وفيه مفتاح الاقتران والإعدادات والسجل.
   - ينسخ الإضافة إلى `%APPDATA%\Adobe\Lightroom\Modules`، فيحمّلها Lightroom وحده.
   - يضيف «lightroom» إلى إعدادات Claude Desktop، مع نسخة احتياطية من الملف.
4. أغلق Claude Desktop تمامًا (من أيقونة شريط المهام > Quit) ثم افتحه.
5. أغلق Lightroom Classic ثم افتحه. يجب أن تظهر الإضافة في File > Plug-in Manager باسم **Lightroom MCP Safe**.
6. في Lightroom اختر **File > Plug-in Extras > Start accepting AI requests**. يلزم ذلك بعد كل تشغيل لـ Lightroom، وهو مقصود للأمان.
7. في Claude اكتب: «شغّل lr_status». يجب أن تظهر `ready: true`.

## الاستخدام اليومي
- حدد الصور في Lightroom، ثم اطلب من Claude ما تريد، مثل: «حرّر هذه الصورة كبورتريه طبيعي»، أو «افرز صور هذا المجلد»، أو «صدّر المختار لإنستغرام».
- كل تعديل يظهر في History ويمكن التراجع عنه بـ Ctrl+Z.
- العمليات الخطرة، وأي تعديل على أكثر من 50 صورة، ومنح أي مجلد جديد: كلها تظهر لك في نافذة **Approve / Deny** داخل Lightroom.
- للإيقاف الفوري: **File > Plug-in Extras > Stop accepting AI requests**.
- لمعرفة الحالة: **File > Plug-in Extras > AI bridge status...**

## منح مجلد عند الطلب
إن طلبت التصدير إلى مجلد غير مسموح، فسيطلب Claude الإذن بأداة `folder_grant`، وتظهر لك نافذة فيها مسار المجلد بالضبط. لا يُمنح شيء قبل أن تضغط Approve.

## إعدادات اختيارية
تُشغَّل من داخل `Documents\Lightroom MCP Safe`:
- طلب موافقة على كل كتابة: `node app\setup.js --approve-writes`
- إلغاء نافذة الموافقة للاستيراد: `node app\setup.js --no-import-approval` (وإعادتها: `--import-approval`)
- إلغاء نافذة الموافقة لإزالة الصور من الكتالوج: `node app\setup.js --no-remove-approval` (وإعادتها: `--remove-approval`). الملفات على القرص لا تُحذف أبدًا.
- إلغاء نافذة الموافقة لمنح المجلدات: `node app\setup.js --no-grant-approval` (وإعادتها: `--grant-approval`). تبقى مجلدات النظام والمجلدات المخفية وجذور الأقراص مرفوضة.
- تغيير حد الموافقة الجماعية: `node app\setup.js --bulk-threshold 20`
- إلغاء مجلد: `node app\setup.js --revoke "D:\Exports"`
- تجديد مفتاح الاقتران: `node app\setup.js --rotate-key`، ثم أعد تشغيل Claude وLightroom.

## إزالة التثبيت
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\windows\uninstall.ps1 -Purge
```

## حل المشكلات
- **not connected:** Lightroom مغلق، أو الإضافة معطّلة في Plug-in Manager، أو لم يُعد تشغيل Claude Desktop بعد التثبيت.
- **not accepting requests:** اختر Start accepting AI requests من قائمة Plug-in Extras.
- **The server refused the pairing key:** شغّل المثبّت مرة أخرى، ثم أعد تشغيل Claude وLightroom.
- **فشل الأقنعة أو Auto:** يجب أن تكون الصورة ظاهرة في المصدر الحالي (المجلد أو المجموعة المفتوحة في Library).

# Lightroom MCP Safe

[العربية](#العربية) · [English](#english)

---

## العربية

خادم MCP احترافي وآمن يربط أدوات الذكاء الاصطناعي (مثل Claude) بـ **Adobe Lightroom Classic 15 و16**، عبر إضافة Lua محلية داخل Lightroom. يغطي الفرز والتنظيم والتحرير غير المدمّر الكامل والأقنعة والتصدير، بـ 56 أداة ودليل مدمج يشرح سير العمل الاحترافي.

### ما الذي يجعلها آمنة
| التهديد | الحماية |
|---|---|
| تنفيذ كود داخل Lightroom | لا توجد أداة لتشغيل سكربت. الإضافة تنفّذ قائمة عمليات ثابتة فقط، ولا تحتوي `loadstring` ولا `dofile` ولا أوامر شِل (تتحقق الاختبارات وCI من ذلك). |
| عملية أخرى تتصل بالخادم أو تنتحل أحد الطرفين | الخادم يستمع على 127.0.0.1 فقط. كل رسالة في الاتجاهين موقّعة بـ HMAC-SHA256 بمفتاح 256-bit ومربوطة بـ nonce جديد، ويُمنع إعادة إرسالها. يُقفل الخادم بعد 5 محاولات فاشلة في الدقيقة، ويرفض أي طلب من متصفح. |
| عمليات مدمّرة | ثلاثة مستويات (قراءة / كتابة / خطر). الخطرة (الاستيراد، الإزالة من الكتالوج، إعادة الضبط، حذف الأقنعة) ومنح المجلدات وأي تعديل على أكثر من 50 صورة تنتظر ضغطك **Approve** في نافذة داخل Lightroom. |
| مفتاح الإيقاف | استقبال الطلبات **معطّل عند كل تشغيل لـ Lightroom**. يُفعَّل ويُوقف من File > Plug-in Extras. |
| قراءة أو كتابة ملفات عشوائية | الاستيراد والتصدير محصوران في مجلدات تحددها، ويُفحص ذلك في الخادم ثم في الإضافة. لا يُحذف أي ملف ولا يُستبدل أبدًا (التصدير يضيف رقمًا عند تكرار الاسم). |
| تسريب معلومات | الأخطاء بلا مسارات، والمفتاح لا يصل إلى العميل ولا إلى السجل (مختبر)، والتصدير يحذف بيانات الموقع افتراضيًا. السجل محلي ومنقّح، ولا إنترنت ولا telemetry. |
| حقن تعليمات عبر العناوين والكلمات المفتاحية | كل نتيجة موسومة كمحتوى غير موثوق. |
| فقدان عمل | كل أداة = خطوة في History يمكن التراجع عنها. Snapshot تلقائية قبل أي تعديل جماعي، ونسخ افتراضية لتجربة تحرير آخر. |

لا توجد ميزات سحابية أو توليدية (Generative Remove وغيرها) عمدًا. أقنعة Subject وSky تعمل على الجهاز نفسه.

### المتطلبات
Lightroom Classic 15 أو 16 على Windows، وNode.js 20 أو أحدث.

### التثبيت على Windows
1. نزّل `lightroom-mcp-safe-v1.0.9.zip` من صفحة Releases وفك ضغطه.
2. شغّل:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\windows\install.ps1 -Media "D:\Photos" -Output "D:\Exports"
   ```
3. أعد تشغيل Claude Desktop وLightroom Classic.
4. في Lightroom اختر: **File > Plug-in Extras > Start accepting AI requests**.

لا يلزم Developer Mode ولا لصق رمز اقتران، فالإضافة تُحمَّل تلقائيًا من مجلد Modules وتقرأ المفتاح بنفسها. الدليل الكامل بالعربية: [docs/SETUP-AR.md](docs/SETUP-AR.md).

### الأدوات (56)
- **الكتالوج (10):** نظرة عامة، المجلدات، المجموعات، الكلمات المفتاحية، البحث (تقييم، علم، لون، كلمة، اسم ملف، كاميرا، عدسة، نوع، تاريخ، مجلد، مجموعة)، التحديد (قراءة وتعيين)، تفاصيل صورة، معاينة الصورة لـ Claude، تبديل الوحدة.
- **التنظيم (14):** تقييم، Pick/Reject، لون، عنوان ووصف وحقوق (مع العربية)، إضافة وإزالة كلمات، مجموعة، مجموعة ذكية، إضافة وإزالة من مجموعة، نسخ افتراضية، تدوير، استيراد*، إزالة من الكتالوج*.
- **التحرير (20):** Basic، Tone Curve، HSL، Color Grading، Detail، Effects، Lens، Transform/Upright، Calibration، أبيض وأسود، قص واستقامة، Profile، Auto Tone/WB، قراءة الإعدادات، كتابة متقدمة بأي إعداد مسموح، نسخ الإعدادات (Sync)، قائمة الإعدادات المسبقة وتطبيقها، Snapshot، إعادة ضبط*.
- **الأقنعة (5):** إنشاء (Subject، Sky، Background، Radial، Linear، Luminance، Color، Depth) مع تعديل محلي، تعديل، عكس، قائمة، حذف*.
- **التصدير (1):** JPEG وTIFF وPSD وDNG والأصل، مع الأبعاد والجودة ومساحة اللون والحدة والتسمية والبيانات الوصفية.
- **عام (6):** `lr_status`، `lr_guide` (13 موضوعًا)، `batch_run`، `folder_grant` / `folder_list` / `folder_revoke`.

(*) خطرة: تنتظر Approve.

### المهارة
`skills/lightroom-pro/SKILL.md` تعلّم Claude قواعد العمل الاحترافي الآمن في Lightroom.

### التطوير
```
npm ci && npm run check    # typecheck + lint + tests + build
node scripts/smoke.mjs     # MCP over stdio
```
الخادم في `src/server/` (TypeScript)، والإضافة في `src/plugin/lightroom-mcp-safe.lrplugin/` (Lua 5.1)، والعمليات في ملفات `Ops*.lua`. لإضافة عملية: `reg("name", level, fn)` في الإضافة، وتعريف أداة في `src/server/tools/`. اختبار contract يفشل إن اختلفا. اختبار طرف لطرف يشغّل كود الإضافة الحقيقي على Lua 5.1 مع محاكاة Lightroom ويتصل بالخادم الحقيقي.

### المساهمة
المشروع مفتوح للمساهمة من الجميع: اقرأ [CONTRIBUTING.md](CONTRIBUTING.md). أبلغ عن الثغرات الأمنية بشكل خاص (انظر [SECURITY.md](SECURITY.md)).

---

## English

A hardened, professional MCP server that lets AI assistants work in **Adobe Lightroom Classic 15/16** through a local Lua plugin: culling, organizing, full non-destructive developing, masking and export. It has 56 tools and a built-in guide to professional workflows.

### Security model
- **No code execution.** The plugin runs a fixed list of operations. There is no `loadstring`, `dofile`, shell or `LrTasks.execute`, and tests and CI enforce this.
- **Signed loopback polling.** Lightroom plugins cannot accept connections, so the plugin polls the server on 127.0.0.1 over HTTP. Every message in both directions is HMAC-SHA256-signed with a 256-bit key and bound to a fresh nonce, with replay and skew checks. After repeated failures the server locks out new attempts, and it refuses browser requests (any Origin header).
- **Kill switch.** Accepting requests is off at every Lightroom start. Turn it on or off from File > Plug-in Extras.
- **Approvals.** Dangerous operations (import, remove from catalog, reset, delete masks), folder grants and writes on more than 50 photos wait for **Approve** in a Lightroom dialog. The plugin re-checks levels and expiry.
- **Folder allowlists** for import and export, checked in the server and again in the plugin. Files are never deleted or overwritten.
- **No leaks.** Errors carry no paths. The key never reaches the client or the audit log (tested). Exports drop GPS data by default. There is no network beyond loopback and no telemetry. Results are marked as untrusted content.
- **No lost work.** Every call is one History step. An automatic snapshot is taken before bulk edits, and virtual copies are available.

### Install (Windows)
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\windows\install.ps1 [-Media DIR] [-Output DIR] [-InstallDir DIR]
```
Restart Claude Desktop and Lightroom Classic, then choose File > Plug-in Extras > Start accepting AI requests. The plugin is installed into `%APPDATA%\Adobe\Lightroom\Modules` and loads automatically. It reads the pairing key from `%APPDATA%\lr-mcp-safe`, so there is nothing to paste. Manual test plan: [docs/LR-TEST-CHECKLIST.md](docs/LR-TEST-CHECKLIST.md).

### Development
```
npm ci && npm run check
node scripts/smoke.mjs
```
The end-to-end test runs the real plugin Lua under `lua5.1`, with mocked Lightroom SDK modules, against the real HTTP bridge.

### Contributing
Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems privately (see [SECURITY.md](SECURITY.md)).

### License
MIT © 2026 Ahmed Aref. Not affiliated with or endorsed by Adobe.

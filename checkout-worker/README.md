# חיבור התשלום ל-SUMIT

האתר עצמו לא יכול לפנות ל-SUMIT, כי מפתח ה-API חייב להישאר סודי.
לכן יש "שרת קטן" (Cloudflare Worker, חינמי) שמחזיק את המפתח:
הקונה ממלאת עגלה ופרטים → השרת הקטן מבקש מ-SUMIT דף תשלום עם הסכום → הקונה משלמת ב-SUMIT (סליקה דרך Upay) → חוזרת לדף התודה באתר.

המחירים נלקחים מהקובץ `worker.js` בלבד, כך שאי אפשר לשנות אותם מהדפדפן.

## הקמה (פעם אחת, בערך 15 דקות)

### 1. ב-SUMIT: מספר חברה ומפתח API
1. ודאי שמודול ה-API מותקן בחשבון.
2. בדף המפתחים של SUMIT (app.sumit.co.il/developers/api) העתיקי את **מספר החברה (Company ID)** וצרי **מפתח API פרטי (API Key)**.
   אל תשלחי את המפתח במייל או בצ'אט — הוא נכנס רק ל-Cloudflare בשלב 2.

### 2. ב-Cloudflare: יצירת ה-Worker
1. פתחי חשבון חינמי ב-https://dash.cloudflare.com.
2. **Workers & Pages → Create → Create Worker**. שם: `ayelet-checkout`. לחצי **Deploy**.
3. **Edit code**: מחקי את כל מה שיש, הדביקי את כל התוכן של `checkout-worker/worker.js`, ולחצי **Deploy**.
4. **Settings → Variables and Secrets → Add**:
   - `SUMIT_COMPANY_ID` — מספר החברה (Type: Text)
   - `SUMIT_API_KEY` — מפתח ה-API (Type: **Secret**)
   ולחצי **Deploy**.
5. העתיקי את כתובת ה-Worker (נראית כמו `https://ayelet-checkout.<שם>.workers.dev`).

### 3. באתר: חיבור הכפתור
בקובץ `shop/config.js` הדביקי את כתובת ה-Worker בין המירכאות, ופרסמי (או שלחי לי את הכתובת ואעשה את זה).
מרגע זה כפתור "לתשלום" בעגלה פעיל.

### 4. בדיקה
בצעי הזמנה אחת קטנה בעצמך (למשל כרטיס ברכה) ובדקי ש:
- נפתח דף התשלום של SUMIT עם הסכום הנכון,
- אחרי התשלום חוזרים לדף התודה והוא מציג "התשלום התקבל",
- החשבונית נוצרה ב-SUMIT ונשלחה במייל.

## שמירת ההזמנות בגיליון
כל הזמנה יכולה להיכנס אוטומטית לגיליון Google Sheets, עם עמודה לסמן מי קיבל את ההזמנה.
ההוראות ב-`orders-sheet/README.md`. בקצרה, מוסיפים ל-Worker עוד שני משתנים:
- `ORDERS_SHEET_URL`: כתובת ה-Web app של הסקריפט בגיליון (Type: Text)
- `ORDERS_SHEET_TOKEN`: הקוד הסודי שהסקריפט הדפיס (Type: **Secret**)

בלי שני המשתנים האלה החנות עובדת כרגיל, פשוט בלי הגיליון.

## שינוי מחירים או מוצרים
המחירים מופיעים בשני מקומות, וצריך לעדכן את שניהם:
- `shop/shop.js` ו-`shop/index.html` — מה שמוצג באתר.
- `checkout-worker/worker.js` — מה שבאמת נגבה. אחרי שינוי, הדביקי את הקובץ מחדש ב-Cloudflare (שלב 2.3).

דמי משלוח: `SHIPPING_PRICE` בראש `worker.js` ובראש `shop/shop.js` (כרגע 35 ש״ח; איסוף עצמי חינם).

## השיא העולמי במשחק (/game/)
המשחק ״נגמרו הטוקנים״ שומר שיא עולמי אחד (שם, שניות ותאריך) באותו Worker, במאגר KV החינמי של Cloudflare.
בלי השלבים האלה המשחק עובד כרגיל, רק בלי השיא העולמי.

1. ב-Cloudflare: **Storage & Databases → Workers KV → Create a namespace**. שם: `tokens-game`.
2. ב-Worker `ayelet-checkout`: **Settings → Bindings → Add → KV namespace**.
   - Variable name: `GAME_KV`
   - KV namespace: `tokens-game`
   ולחצי **Deploy**.
3. **Edit code**: הדביקי מחדש את כל התוכן של `checkout-worker/worker.js` (הגרסה החדשה כוללת את המשחק) ולחצי **Deploy**.
4. בדיקה: פתחי את `https://ayelet-checkout.ayelet-12-6.workers.dev/game/record`. אמור להופיע `{"enabled":true,"record":null}`.

המשחק לא קשור לחנות או ל-SUMIT ולא נוגע בהם. הוא רק משתמש באותו Worker, כי הוא כבר קיים. השיא מאומת בשרת: אי אפשר לשלוח תוצאה של יותר שניות ממה שבאמת עבר מאז תחילת המשחק.

**למחוק או לאפס שם** (למשל שם לא ראוי): Workers KV → `tokens-game` → המפתח `record` → Delete. אחרי המחיקה השיא הבא שיושג נכנס מחדש.

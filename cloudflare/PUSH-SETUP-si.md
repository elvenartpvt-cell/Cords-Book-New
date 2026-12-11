# ChordBook phone notifications: Cloudflare setup (සිංහලෙන්)

මේක කළාම, owner පණිවිඩ box දෙකෙන් යවන පණිවිඩ, notifications ON කරපු අයගේ phone එකට notification එකක් විදියටත් යනවා.
Setup එක නොකළත් app එක හරියට වැඩ කරනවා. එතකොට පණිවිඩ පේන්නේ app එක open කරද්දී popup එකක් විදියට විතරයි.

## පටන් ගන්න කලින්
- Cloudflare එකේ දැන් තියෙන Worker code එක මුලින්ම copy කරලා කොහේ හරි save කරගන්න (backup). මොකක් හරි වැරදුනොත් ඒක ආපහු paste කරලා Deploy කරන්න පුළුවන්.
- Private key එක කාටවත් දෙන්න එපා. Chat එකක, WhatsApp එකක, GitHub එකේ දාන්න එපා. ඒක යන්නේ Cloudflare එකේ Secret එකකට විතරයි.

## 1. Keys හදාගන්න
1. `push-keys.html` page එක open කරන්න (link එක Claude දීලා තියෙනවා).
2. **Keys හදන්න** ඔබන්න. කොටු දෙකක් පේනවා: VAPID_PUBLIC සහ VAPID_PRIVATE.
3. මේ page එක keys හදන්නේ ඔයාගේ phone / computer එක ඇතුළේ විතරයි, කොහෙවත් යවන්නේ නැහැ.

## 2. Keys Cloudflare එකට දාන්න
1. dash.cloudflare.com → **Workers & Pages** → ChordBook worker එක (cordsbook) ඔබන්න.
2. **Settings** → **Variables and Secrets** → **Add**.
3. මේ තුන දාන්න:
   - `VAPID_PUBLIC` → Type: **Text** → Value: page එකේ 1 වෙනි කොටුව.
   - `VAPID_PRIVATE` → Type: **Secret** → Value: page එකේ 2 වෙනි කොටුව (`{` වලින් පටන් ගන්න මුළු එකම).
   - `VAPID_SUB` → Type: **Text** → Value: `mailto:` සහ ඔයාගේ email එක. උදා: `mailto:you@example.com`
4. Save / Deploy ඔබන්න.

## 3. Notifications තියාගන්න storage එකක් (KV)
1. Cloudflare එකේ **Storage & Databases** → **KV** → **Create a namespace** → නම: `chordbook-push` → Create.
2. ආපහු Worker එකට යන්න → **Settings** → **Bindings** → **Add** → **KV namespace**.
3. Variable name: `PUSH_KV` (හරියටම මේ විදියට, capital අකුරු) → Namespace: `chordbook-push` → Save / Deploy.

## 4. Code එක එකතු කරන්න
1. Worker එකේ **Edit code** ඔබන්න.
2. Code එකේ `export default {` කියන පේළිය හොයාගන්න (සාමාන්‍යයෙන් එක තැනයි තියෙන්නේ).
3. ඒක මෙහෙම වෙනස් කරන්න: `const chordbookApp = {`
4. Code එකේ **අන්තිමටම** යන්න, `cloudflare/push-addon.js` file එකේ තියෙන මුළු code එකම paste කරන්න.
5. **Deploy** ඔබන්න.

⚠️ Code එකේ `export default {` නැතුව `addEventListener('fetch'` කියලා තියෙනවා නම්, මේ code එක paste කරන්න එපා. Claude ට කියන්න, ඒ විදියට හදලා දෙන්නම්.

## 5. හරිද කියලා බලන්න
- Browser එකේ මේක open කරන්න: `https://cordsbook.elvenart-pvt.workers.dev/push/key`
- `{"key":"B...` වගේ දෙයක් පේනවා නම් හරි.
- `PUSH_NOT_SET_UP` පේනවා නම්: 2 සහ 3 පියවර ආයේ බලන්න (නම් හරියටම තියෙනවද කියලා).
- App එකේ songs search, register වගේ අනිත් දේවල් කලින් වගේම වැඩ කරනවද කියලත් බලන්න. වැඩ නැත්නම් backup code එක ආපහු දාලා Deploy කරලා Claude ට කියන්න.

## 6. ඊට පස්සේ app එකේ
- v33 live වුණාට පස්සේ, About එකේ **🔔 Phone notifications** switch එක පේනවා. ඒක ON කරපු අයට විතරයි notification එන්නේ.
- iPhone: app එක Home Screen එකට දාලා තියෙන්න ඕනේ, iOS 16.4 හෝ ඊට අලුත් වෙන්න ඕනේ.
- Owner: පණිවිඩය යැව්වාම box එකේම "Phone notification X දෙනෙකුට ගියා" කියලා පේනවා.
- Cloudflare free plan එකේ එක පාරකට 40 දෙනා ගානේ යවනවා. App එක ඉබේම කිහිප පාරක් යවලා ඔක්කොටම යවනවා.

## Claude උපකල්පනය කරපු දේවල්
- දැන් තියෙන Worker code එක `export default { async fetch(request, env, ctx) { ... } }` විදියට ලියලා තියෙනවා.
- Password එක වැරදි නම් `/owner/live` එක error එකක් දෙනවා (app එකත් ඒක දැනටමත් පාවිච්චි කරනවා). Owner කියලා check කරන්නේ ඒකෙන්.
- `/push/...` සහ `/owner/push` කියන paths දැන් තියෙන code එකේ පාවිච්චි කරලා නැහැ.

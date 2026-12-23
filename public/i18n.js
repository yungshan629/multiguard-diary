const lowerFirst = (x) => x.charAt(0).toLowerCase() + x.slice(1);
const T = {
  en: {
    log: "Today", trends: "Trends", labs: "Blood tests", album: "Photos", settings: "Settings", method: "Method", other: "中文", signout: "Sign out",
    demoNote: "You are looking at a demo. The cat, the clinics and every number here are invented. The detector is the real one.",
    passcode: "Passcode", signin: "Sign in", signinHelp: "This diary is private. The public demo needs no passcode.", openDemo: "Open the demo",
    date: "Date", weight: "Weight", 
    
    t_cold: "Cold day", t_food_change: "Food changed", t_vet: "Vet visit", t_medication: "Medication changed", t_visitor: "Visitors or noise", t_away: "I was away",
    photo: "Photo", save: "Save today", saveDay: "Save this day", saved: "Saved", saving: "Saving…", 
    
    
    
    
    
    
    
    
    refLoss: (p, r) => `${p}% below the reference weight of ${r} kg`, refGain: (p, r) => `${p}% above the reference weight of ${r} kg`, refSame: (r) => `Same as the reference weight of ${r} kg`,
    reading1: "Reading", 
    cusum: "Accumulated evidence of decline", threshold: "Alert line", table: "Show as a table", last30: "30 days", last90: "90 days", all: "All",
    remove: "Delete", removeAsk: "Press again to delete",
    q_dark: "Too dark to rely on", q_blurred: "Blurred", q_partly_hidden: "Partly hidden",
    p_curled: "Curled up", p_loaf: "Loaf, paws tucked", p_stretched: "Stretched out", p_sitting: "Sitting", p_standing: "Standing", p_hunched: "Hunched", p_unclear: "Posture unclear",
    
    vetSummary: "Summary for the vet", vetHelp: "Plain English, built from your records only.", copy: "Copy", copied: "Copied",
    uploadTitle: "Add a blood test", uploadHelp: "PDFs or clear photos. You can pick several files at once, whether they are pages of one report or different reports. Each file is read twice. If both readings agree and nothing looks unusual, it is saved straight away. Otherwise you check only the values in doubt.", upload: "Choose file", uploading: "Reading the report. This can take up to a minute…", manual: "Type values in instead",
    noAi: "Automatic reading is off because no Gemini key is set. You can still upload the file and type the values in.",
    check: "Check these values against the report", checkHelp: "Compare every number, unit and range with the original.", checkSome: "Only these need a look. Compare them with the original.", restOk: (n) => `Show the other ${n}, nothing unusual`, unverified: "The second reading failed, so please check every value.", missed: (x) => `Possibly missing from this list: ${x}`, noDate: "The sample date was unclear. Enter it from the report.", autoSaved: "Both readings agree and nothing looks unusual. Saved.", autoNote: "Saved automatically after two matching readings.", w_disagree: "The two readings of this line did not match.", w_outside: "Outside the report's range. Make sure it was read correctly.", w_jump: "At least double or half the previous result. Check the number and unit.", reportDate: "Sample date", clinic: "Clinic", fullsize: "Open the original", confirm: "Values are correct, save", later: "Finish later", addRow: "Add a value",
    analyte: "Test", value: "Value", unit: "Unit", low: "Ref. low", high: "Ref. high",
    w_unit: "This unit is not recognised, so the value will not be charted.", w_implausible: "This number looks far out. Check the decimal point.", w_range: "The low end of the range is above the high end.", w_flag: "The report's own high/low mark does not agree with these numbers.",
    draft: "Waiting for your check", review: "Check values", noReports: "No blood tests yet.", labTrends: "Changes over time", labHelp: "Older results in mg/dL are converted so clinics can be compared. The shaded range is the one printed on each report. Laboratories differ, so small changes between clinics may not be real.", vsPrev: (p) => `${p} since the previous test`, outside: "Outside the report's range", reports: "Reports", edit: "Edit", original: "Original", dup: "This file is already in the diary.", latest: "Latest",
    catName: "Cat's name", refWeight: "Reference weight", 
    saveSettings: "Save settings", exportData: "Download all data", 
    
    
    m2: "What the simulation shows", 
    m3: "Where the AI stops", 
    m4: "What this is not", m4t: "It is not a diagnostic tool and has not been validated on real clinical outcomes. A quiet chart does not mean a healthy cat.", code: "Code on GitHub",
    e_wrong_passcode: "That passcode is not right.", e_too_many_attempts: "Too many attempts. Wait 15 minutes.", e_not_configured: "The server secrets are not set up yet. See the README.", e_signed_out: "You have been signed out.", e_bad_weight: "Weight must be between 0.3 and 20 kg.", e_bad_date: "Check the date.", e_bad_file_type: "Use a PDF, JPEG, PNG or WebP file.", e_file_too_big: "That file is too big.", e_ai_failed: "the AI service returned an error.", e_ai_unreachable: "the AI service did not answer.", e_ai_busy: "the AI service is overloaded right now.", e_ai_quota: "the free AI quota is used up for now.", uploadingN: (i, n) => `Reading file ${i} of ${n}. Each can take about a minute…`, batchDone: (a, b, c) => [a && `${a} saved`, b && `${b} to check`, c && `${c} already in the diary`].filter(Boolean).join(", "), moreAfter: (n) => `${n} more after this`, checkRest: "The values look fine. Only the note below needs an answer.", dateHint: (d) => `No date was found on this file. The others you added are from ${d}, so that is filled in. Change it if it is wrong.`, labDate: "Test date", labLatest: " (latest)", vetSaid: "What the vet said", vetBy: (a) => `${a}, printed on the report`, vetPrinted: "Printed on the report", vetTold: "Entered by you", vetOriginal: "Original wording", vetRemarks: "Laboratory remarks",
    vetUnread: "This file has not been checked for a vet's comments yet.", vetRead: "Read the vet's comments", vetReading: "Reading…", vetReadDone: "Comments read",
    vetAsk: "What did the vet say about this test?", vetAskHelp: "No comments were found on the report. Type or say what you were told, so it stays with the results.", vetHint: "Kidneys slightly worse than last time, recheck in three months", vetSave: "Save the explanation", vetSpeak: "Say it instead", vetAdd: "Add what your vet told you", vetEdit: "Edit the vet's explanation", vetCompare: "Compare with the results", vetSavedOnly: "Saved, but not yet compared with the results: ", cancel: "Cancel",
    vetNext: "Suggested next steps", gapTitle: "You could ask about this", gapMissed: (x) => `${x}: not mentioned in the vet's comments.`, gapConflict: (n, says, v, is) => `${n}: the comments say ${says}, but the report shows ${v}, which is ${is}.`, gapHelp: "It may simply not matter. The vet knows the whole picture.", gapNone: "The vet's comments cover every result that is out of range.",
    says_high: "high", says_low: "low", says_normal: "normal", nt_each: "What each result can mean", iv_mentioned: "Covered by the vet", iv_ruled_out: "Not significant, according to the vet", iv_missed: "Not mentioned", nt_some: (a, n) => `${a} of ${n} results are outside the range`, nt_ok: (n) => `All ${n} results are within the range`, nt_date: (d, n) => `Test of ${d}${n > 30 ? `, ${n} days ago. Things may have changed since.` : "."}`, nt_weight: "Weight has been falling too. Tell the vet both things together.", nt_foot: "The vet's comments come first. The other notes come from fixed rules and general knowledge. They do not know your cat's history and are not a diagnosis. If a cat stops eating, struggles to breathe or cannot pass urine, call a vet the same day whatever the numbers say.", reread: "Read it again", rereadDone: "Read. Check the marked values.", e_no_ai_key: "no Gemini key is set.", e_not_a_report: "no blood-test values were found.", e_bad_result: "Every row needs a test name and a number.", e_network: "No connection. Nothing was saved.", e_other: "Something went wrong. Try again.",
    aiFail: "The report is saved, but could not be read: ", typeIn: "Try again in a few minutes, or type the values in below.",
    rereadPhoto: "Photo read", albumAdd: "Add photos to keep", albumHelp: "Up to 50 at a time, old ones too. They are sorted by the day they were taken and are not sent to the AI.", albumAdding: (i, n) => `Adding ${i} of ${n}…`, albumAdded: (n) => `${n} added`, albumLoading: "Loading photos…", albumCount: (n) => `${n} photo${n === 1 ? "" : "s"}`, albumEmpty: "Photos of the face and body from the Today page appear here too.", albumMore: "Show more", newer: "Newer", older: "Older", close: "Close", shootFace: "Photo of the face", readingFace: "Looking at the face…", facePhoto: "Face", facePhotos: "All face photos", faceTitle: "Signs of pain in the face", faceTip: "Try for one face photo a day: awake, calm, facing you, not eating or grooming.", faceNone: "Take a photo of the face from the Today page.",
    faceLevel_high: (x) => `Possible pain: ${x}. Look again in a few minutes while the cat is awake and calm. If it is still like this, call your vet today. Never give human painkillers: they can kill a cat.`, faceLevel_watch: (x) => `More signs of pain than usual for this cat: ${x}. Keep an eye on it and take another photo in a few hours.`, faceLevel_low: (x) => `Below the level that suggests pain: ${x}.`, faceNoAi: "Not read by the AI. Read it again, or score it yourself.", faceWas: (x) => `Corrected by you. The AI gave ${x}.`, faceMine: "Scored by you", faceFix: "Not right? Change it", faceFixed: (a, n) => `You corrected ${a} of ${n} scores.`,
    faceTurn: "The face is not towards the camera. Try again from the front.", face_sleeping: "The cat looks asleep, so the face cannot be scored. Try again when awake.", face_grooming: "The cat is grooming, so the face cannot be scored. Try again when calm.", face_eating: "The cat is eating, so the face cannot be scored. Try again afterwards.", face_vocalising: "The mouth is open, so the face cannot be scored. Try again when calm.", faceUnclear: "Not clear enough to score. Try again in better light.",
    faceScoreIt: "Score it myself", faceSave: "Save", faceFew: "At least three parts must be visible.", faceHow: "Change only the parts you disagree with.", faceManual: "Official guide with pictures",
    fp_hidden: "Cannot see", fp_ears: "Ears", fp_ears_0: "Forward", fp_ears_1: "Slightly apart", fp_ears_2: "Turned out", fp_eyes: "Eyes", fp_eyes_0: "Open", fp_eyes_1: "Partly closed", fp_eyes_2: "Squinting", fp_muzzle: "Muzzle", fp_muzzle_0: "Round, relaxed", fp_muzzle_1: "Slightly tense", fp_muzzle_2: "Flat, tense", fp_whiskers: "Whiskers", fp_whiskers_0: "Loose, curved", fp_whiskers_1: "Slightly straight", fp_whiskers_2: "Straight, forward", fp_head: "Head", fp_head_0: "Above shoulders", fp_head_1: "Level", fp_head_2: "Below, or chin down",
    faceLine: "Score, out of 10", faceCut: "Level where pain relief is advised", faceLimit: "Uses the Feline Grimace Scale, made for sudden pain such as after surgery or injury. It does not work for long-term pain such as arthritis. The AI can miss pain, so trust what you see.", e_bad_face: "Score at least three parts.", shootCat: "Photo of the body", shootBowl: "Photo of the bowl", startRec: "Talk about today", stopRec: "Stop", recording: "Recording. Say how eating, mood and litter have been. Stops by itself after 2 minutes.", listening: "Writing down what you said…",
    heard: "Filled in from your recording. Check it, then save.", heardNothing: "No speech was heard. Try again closer to the phone.", micDenied: "The microphone is blocked. Allow it in the browser, or type instead.", micFail: "That recording could not be read. Try again, or type instead.",
    reading: "Comparing with the reference photo…", readingBowl: "Looking at the bowl…", photoSaved: "Photo saved", photoFail: "Photo saved, but it could not be read: ", noAiToday: "Photo comparison and voice notes need a Gemini key. Photos are still saved, and you can type.",
    ask_appetite: "Eating, compared with usual", appetite_0: "Almost none", appetite_1: "Less", appetite_2: "Usual", appetite_3: "More", ask_activity: "Energy, compared with usual", activity_0: "Almost none", activity_1: "Quieter", activity_2: "Usual", activity_3: "Livelier",
    notEating: "If a cat eats almost nothing for a whole day, call a vet the same day.", bowlSays: (x) => `From the bowl photo: ${x}`, left_none: "bowl empty", left_little: "a little left", left_half: "about half left", left_most: "most of it left", left_untouched: "untouched", left_unclear: "cannot tell. Add a photo from before the meal", noBowl: "No bowl found", noCat: "No cat found",
    note: "What you noticed", noteHint: "Type here, or use the microphone", happened: "Anything else today?", t_vomiting: "Vomiting", t_stool: "Litter box change", t_drinking: "Drinking more",
    weighFirst: (n) => `Weigh on three days in a row to set the baseline. This is day ${n}.`, weighWeekly: (n) => `Last weighed ${n} days ago. Once a week is enough.`, addWeight: "Add a weight", otherDay: "Record another day",
    m_weight: "Weight", m_appetite: "Appetite", m_activity: "Energy", collecting: (n, need) => `Building the weight baseline: ${n} of ${need}`, collectingHelp: "Three readings on three days are enough. After that, once a week.",
    v_none: (m) => `${m}: not enough records yet`, v_noneHelp: "One tap on the days you remember is enough. Skipped days are ignored.", v_stable: (m) => `${m} is steady`, v_up: (m) => `${m} is above the baseline`, v_down_weight: (m, d) => `${m} has been drifting down since about ${d}`, v_down_tap: (m, d) => `${m} has often been below usual since about ${d}`,
    s_down: (d) => `Raised on ${d}. This is a change from the usual, not a diagnosis. Worth showing the summary below to a vet.`, s_up: "If this is the new normal, move the baseline in Settings.", s_stable: (a, b) => `Usual range ${a} to ${b} kg, fixed from the first three readings.`, s_stableTap: (a, n) => `Below usual on ${a} of the last ${n} recorded days.`,
    band: "Usual range (fixed)", rolling: "Rolling range (last 4)", showRolling: "Compare with a rolling range", rollingHelp: "The rolling range sinks with the readings, so a slow decline rarely stands out.", lessThan: "Less than usual", usualOrMore: "Usual or more",
    ph_change: (x) => `Photos suggest a change: ${lowerFirst(x)}`, ph_same: "No lasting change in the photos", ph_wait: "Photos: waiting for something to compare", ph_hits: (x, a, n) => `${x} in ${a} of the last ${n} comparable photos.`, ph_care: "Photos can mislead. Check by hand and against the weight.", ph_sameHelp: (n) => `Based on the last ${n} comparable photos.`, ph_waitHelp: "The first clear photo from each angle becomes the reference. A side view and one from above, in good light, work best.",
    sign_thinner: "Looks thinner", sign_rougher_coat: "Coat looks rougher", sign_narrower_eyes: "Eyes more closed", sign_more_hunched: "Back more hunched", cmpNone: "Kept as a reference for this angle.", cmpCant: "Too different from the reference photo to compare.", cmpSame: (d) => `No clear difference from ${d}.`, cmpDiff: (d, x) => `Compared with ${d}: ${lowerFirst(x)}.`, refPhoto: "Reference", newPhoto: "Latest", allPhotos: "All photos",
    refHelp: "A healthy past weight, if you know one. It stays put when the baseline moves.", scale: "How you weigh", scale_pet: "Pet or baby scale", scale_held: "Holding the cat on a bathroom scale, minus yourself", baseStart: "Baseline starts", baseHelp: "Weight and photos from this date on are compared with the start of this period. Move it only after a real change, such as recovery from treatment.", exportHelp: "Everything except photos and original files, as JSON.",
    privacy: "Photos, recordings and reports go to Google Gemini to be read. On Gemini's free tier Google may use them to improve its products. Recordings are not stored here. Cover your name and address on reports, or use a paid key.",
    m1: "Made for what people really do", m1t: "Nobody weighs a cat or its food every day. MultiGuard asks for a photo, a spoken note and two taps, on the days you remember. Weight is taken on three days in a row, then once a week. The baseline is frozen, so a slow decline cannot drag its own reference down, and small shortfalls add up until they are unlikely to be chance (a CUSUM chart).",
    m2t: "With weekly weighing and both rules tuned to 10% false alarms per 6 months, a loss of 0.25% a week was noticed in 100% of simulated cats with the fixed baseline and 31% with a rolling average. At the setting used here, a loss of 0.5% a week is noticed after about 6 weeks, with false alarms in 22% of 6-month periods.", m2c: "Simulated data, 20,000 runs per point, 0.05 kg reading noise.",
    m3t: "The model compares two photos without being told which is newer, so it cannot lean towards bad news. One difference means little: a sign is shown only when it appears in 3 of the last 5 comparable photos, next to both pictures. Its real error rate has not been measured yet. Face photos are scored by the model, but a published test found that such models score pain too low, so you can correct any score. The app speaks up at the published level, or when a score is clearly above the cat's own usual. Voice notes are filled in for you to check. Blood tests are read twice and saved only if both readings agree and nothing looks unusual; anything in doubt goes to a person.", e_bad_level: "Choose one of the options.",
  },
  zh: {
    log: "今天", trends: "趨勢", labs: "血檢", album: "相簿", settings: "設定", method: "運作方式", other: "English", signout: "登出",
    demoNote: "這是示範。貓、診所和所有數字都是虛構的，偵測引擎是真的。",
    passcode: "通行碼", signin: "登入", signinHelp: "這本日記是私人的。公開示範不需要通行碼。", openDemo: "看示範",
    date: "日期", weight: "體重", 
    
    t_cold: "天氣冷", t_food_change: "換食物", t_vet: "看獸醫", t_medication: "換藥或調藥", t_visitor: "訪客或噪音", t_away: "我不在家",
    photo: "照片", save: "儲存今天", saveDay: "儲存這一天", saved: "已儲存", saving: "儲存中…", 
    
    
    
    
    
    
    
    
    refLoss: (p, r) => `比參考體重 ${r} kg 少 ${p}%`, refGain: (p, r) => `比參考體重 ${r} kg 多 ${p}%`, refSame: (r) => `和參考體重 ${r} kg 相同`,
    reading1: "紀錄值", 
    cusum: "下降的累積證據", threshold: "提醒線", table: "用表格看", last30: "30 天", last90: "90 天", all: "全部",
    remove: "刪除", removeAsk: "再按一次就刪除",
    q_dark: "太暗，僅供參考", q_blurred: "模糊", q_partly_hidden: "有部分被遮住",
    p_curled: "蜷起來", p_loaf: "母雞蹲", p_stretched: "伸展躺著", p_sitting: "坐著", p_standing: "站著", p_hunched: "弓背", p_unclear: "看不清姿勢",
    
    vetSummary: "給獸醫的摘要", vetHelp: "英文，只使用你記錄的資料。", copy: "複製", copied: "已複製",
    uploadTitle: "加入血檢報告", uploadHelp: "PDF 或清楚的照片，可以一次選多個檔案，同一份報告的不同頁或不同份報告都行。每個檔案會讀兩次，兩次一致又沒有異常就直接儲存；有異常時，只需要核對那幾項。", upload: "選擇檔案", uploading: "正在讀報告，最多可能要一分鐘…", manual: "改用手動輸入",
    noAi: "還沒設定 Gemini 金鑰，所以不會自動讀取。你仍可上傳檔案並手動輸入數值。",
    check: "請和報告核對這些數值", checkHelp: "每個數字、單位和範圍都要和原件比對。", checkSome: "只有這幾項需要看一下，請和原件比對。", restOk: (n) => `顯示其他 ${n} 項（沒有異常）`, unverified: "第二次讀取失敗，請核對每一項。", missed: (x) => `可能漏了這些項目：${x}`, noDate: "採檢日期不清楚，請照報告填上。", autoSaved: "兩次讀取一致，也沒有異常，已直接儲存。", autoNote: "兩次讀取一致，自動儲存。", w_disagree: "兩次讀到的內容不一樣。", w_outside: "超出報告的參考範圍，請確認沒有讀錯。", w_jump: "和前一次相差一倍以上，請檢查數字和單位。", reportDate: "採檢日期", clinic: "診所", fullsize: "開啟原件", confirm: "核對無誤，儲存", later: "之後再核對", addRow: "新增一項",
    analyte: "項目", value: "數值", unit: "單位", low: "參考下限", high: "參考上限",
    w_unit: "無法辨識這個單位，所以不會畫進圖表。", w_implausible: "這個數字差很多，請檢查小數點。", w_range: "參考下限比上限高。", w_flag: "報告上印的偏高／偏低標記和這些數字不一致。",
    draft: "等你核對", review: "核對數值", noReports: "還沒有血檢紀錄。", labTrends: "歷次變化", labHelp: "以 mg/dL 表示的舊報告已換算，不同診所才能比較。陰影是各份報告印的參考範圍。各實驗室有差異，換診所時的小變化不一定是真的。", vsPrev: (p) => `和前一次相比 ${p}`, outside: "超出報告的參考範圍", reports: "報告", edit: "修改", original: "原件", dup: "這份檔案已經在日記裡。", latest: "最近一次",
    catName: "貓的名字", refWeight: "參考體重", 
    saveSettings: "儲存設定", exportData: "下載全部資料", 
    
    
    m2: "模擬結果", 
    m3: "AI 做到哪裡為止", 
    m4: "這不是什麼", m4t: "這不是診斷工具，也沒有用真實臨床結果驗證過。圖表平靜不代表貓一定健康。", code: "GitHub 程式碼",
    e_wrong_passcode: "通行碼不正確。", e_too_many_attempts: "嘗試太多次，請等 15 分鐘。", e_not_configured: "伺服器密鑰還沒設定，請看 README。", e_signed_out: "你已登出。", e_bad_weight: "體重要在 0.3 到 20 kg 之間。", e_bad_date: "請檢查日期。", e_bad_file_type: "請用 PDF、JPEG、PNG 或 WebP。", e_file_too_big: "檔案太大。", e_ai_failed: "AI 服務回傳錯誤。", e_ai_unreachable: "AI 服務沒有回應。", e_ai_busy: "AI 服務目前太忙。", e_ai_quota: "AI 免費額度暫時用完。", uploadingN: (i, n) => `正在讀第 ${i} / ${n} 個檔案，每個大約一分鐘…`, batchDone: (a, b, c) => [a && `${a} 個已存`, b && `${b} 個等你核對`, c && `${c} 個先前已加入`].filter(Boolean).join("，"), moreAfter: (n) => `後面還有 ${n} 個`, checkRest: "數值沒有異常，只需要確認下面這件事。", dateHint: (d) => `這個檔案上沒看到日期。同一批的其他檔案是 ${d}，先幫你填上，不對請改。`, labDate: "檢查日期", labLatest: "（最新）", vetSaid: "醫生的說明", vetBy: (a) => `${a}，印在報告上`, vetPrinted: "印在報告上", vetTold: "你輸入的", vetOriginal: "看原文", vetRemarks: "檢驗室備註",
    vetUnread: "還沒檢查這份檔案有沒有醫生評語。", vetRead: "讀取醫生評語", vetReading: "讀取中…", vetReadDone: "評語讀好了",
    vetAsk: "醫生怎麼說明這次檢查？", vetAskHelp: "報告上沒有找到評語。把醫生說的打字或用說的記下來，就能和數值放在一起。", vetHint: "腎指數比上次高一點，三個月後再驗", vetSave: "儲存醫生說明", vetSpeak: "用說的", vetAdd: "補上醫生口頭說的", vetEdit: "修改醫生說明", vetCompare: "和數值比對", vetSavedOnly: "已儲存，但還沒和數值比對：", cancel: "取消",
    vetNext: "建議的後續", gapTitle: "可以再問醫生", gapMissed: (x) => `${x}：醫生的說明沒有提到。`, gapConflict: (n, says, v, is) => `${n}：說明是${says}，但報告上是 ${v}，屬於${is}。`, gapHelp: "也可能只是不重要，醫生了解的比較完整。", gapNone: "超出範圍的項目，醫生的說明都有涵蓋。",
    says_high: "偏高", says_low: "偏低", says_normal: "正常", nt_each: "各項可能代表什麼", iv_mentioned: "醫生有提到", iv_ruled_out: "醫生認為不重要", iv_missed: "醫生沒提到", nt_some: (a, n) => `${n} 項中有 ${a} 項超出參考範圍`, nt_ok: (n) => `驗的 ${n} 項都在參考範圍內`, nt_date: (d, n) => `${d} 的檢查${n > 30 ? `，已經是 ${n} 天前，現在可能不同。` : "。"}`, nt_weight: "體重也在下降，請把這兩件事一起告訴獸醫。", nt_foot: "請以醫生的說明為準。其他說明依固定規則和一般知識產生，不了解你的貓的病史，也不是診斷。貓如果不吃、呼吸困難或尿不出來，不管數字如何，都要當天聯絡獸醫。", reread: "重新讀取", rereadDone: "讀好了，請看標出來的項目。", e_no_ai_key: "還沒設定 Gemini 金鑰。", e_not_a_report: "找不到血檢數值。", e_bad_result: "每一列都要有項目名稱和數字。", e_network: "沒有連線，內容尚未儲存。", e_other: "出了點問題，請再試一次。",
    aiFail: "報告已存檔，但讀取失敗：", typeIn: "過幾分鐘再試，或在下方手動輸入。",
    rereadPhoto: "照片讀好了", albumAdd: "加入要收藏的照片", albumHelp: "一次最多 50 張，舊照片也可以。會依拍攝日期排列，不會送給 AI。", albumAdding: (i, n) => `正在加入第 ${i} 張，共 ${n} 張…`, albumAdded: (n) => `加入了 ${n} 張`, albumLoading: "正在載入照片…", albumCount: (n) => `${n} 張照片`, albumEmpty: "在「今天」頁拍的臉部和全身照也會出現在這裡。", albumMore: "看更多", newer: "較新", older: "較舊", close: "關閉", shootFace: "拍臉", readingFace: "正在看臉部表情…", facePhoto: "臉部", facePhotos: "所有臉部照片", faceTitle: "臉部的疼痛跡象", faceTip: "盡量每天拍一張臉：醒著、放鬆、正面，不要在吃東西或理毛時拍。", faceNone: "到「今天」頁拍一張臉部照片。",
    faceLevel_high: (x) => `可能在痛：${x}。過幾分鐘，等貓醒著又放鬆時再看一次。如果還是這樣，今天就聯絡獸醫。不要餵人用止痛藥，可能致命。`, faceLevel_watch: (x) => `疼痛跡象比平常多：${x}。多留意，過幾小時再拍一張。`, faceLevel_low: (x) => `沒到疼痛的參考標準：${x}。`, faceNoAi: "AI 沒有讀這張，可以重新讀取或自己評分。", faceWas: (x) => `你修改過，AI 原本評 ${x}。`, faceMine: "你評的", faceFix: "覺得不對？修改", faceFixed: (a, n) => `${n} 次評分中，你修改過 ${a} 次。`,
    faceTurn: "臉沒有朝向鏡頭，請從正面再拍一張。", face_sleeping: "看起來在睡覺，無法評分。醒著時再拍。", face_grooming: "正在理毛，無法評分。安靜下來再拍。", face_eating: "正在吃東西，無法評分。吃完再拍。", face_vocalising: "嘴巴張開，無法評分。安靜下來再拍。", faceUnclear: "照片不夠清楚，無法評分。光線好一點再拍。",
    faceScoreIt: "自己評分", faceSave: "儲存修改", faceFew: "至少要看得到三個部位。", faceHow: "只改你覺得不對的部位就好。", faceManual: "官方圖解說明",
    fp_hidden: "看不到", fp_ears: "耳朵", fp_ears_0: "朝前", fp_ears_1: "稍微分開", fp_ears_2: "往外轉", fp_eyes: "眼睛", fp_eyes_0: "睜開", fp_eyes_1: "半閉", fp_eyes_2: "瞇起來", fp_muzzle: "口鼻", fp_muzzle_0: "圓、放鬆", fp_muzzle_1: "有點緊", fp_muzzle_2: "扁、緊繃", fp_whiskers: "鬍鬚", fp_whiskers_0: "鬆、有弧度", fp_whiskers_1: "有點直", fp_whiskers_2: "直、往前", fp_head: "頭的位置", fp_head_0: "高於肩膀", fp_head_1: "和肩膀平", fp_head_2: "低於肩或縮下巴",
    faceLine: "分數，換算成 10 分", faceCut: "建議止痛的界線", faceLimit: "使用貓咪臉部表情疼痛量表（Feline Grimace Scale），適用於手術後、受傷這類急性疼痛，看不出關節炎等慢性疼痛。AI 可能漏看，覺得不對勁時以你的觀察為準。", e_bad_face: "至少要評三個部位。", shootCat: "拍全身", shootBowl: "拍碗", startRec: "說說今天", stopRec: "停止", recording: "錄音中。說說吃得怎樣、精神如何、有沒有吐或拉肚子。最長 2 分鐘。", listening: "正在把你說的話寫下來…",
    heard: "已根據錄音填好，請看一下再儲存。", heardNothing: "沒有聽到說話，請靠近手機再試一次。", micDenied: "麥克風被擋住了。請在瀏覽器允許使用，或改用打字。", micFail: "這段錄音讀不出來，請再試一次或改用打字。",
    reading: "正在和基準照比較…", readingBowl: "正在看碗裡剩多少…", photoSaved: "照片已儲存", photoFail: "照片已儲存，但讀取失敗：", noAiToday: "照片比較和錄音需要 Gemini 金鑰。現在照片仍會存檔，也可以打字。",
    ask_appetite: "和平常比，吃得怎樣？", appetite_0: "幾乎沒吃", appetite_1: "少一點", appetite_2: "一樣", appetite_3: "多一點", ask_activity: "和平常比，精神如何？", activity_0: "幾乎不動", activity_1: "比較安靜", activity_2: "一樣", activity_3: "比較活潑",
    notEating: "貓如果一整天幾乎沒吃，請當天聯絡獸醫。", bowlSays: (x) => `從碗的照片看：${x}`, left_none: "吃完了", left_little: "剩一點", left_half: "大約剩一半", left_most: "大部分沒吃", left_untouched: "完全沒動", left_unclear: "看不出來，加一張吃之前的照片會更準", noBowl: "沒看到碗", noCat: "沒看到貓",
    note: "注意到的事", noteHint: "可以打字，也可以按上面的麥克風用說的", happened: "今天還有什麼狀況？", t_vomiting: "嘔吐", t_stool: "排便或排尿改變", t_drinking: "喝水變多",
    weighFirst: (n) => `先連續量三天，建立基準。今天是第 ${n} 天。`, weighWeekly: (n) => `上次量是 ${n} 天前。一週一次就夠了。`, addWeight: "加入體重", otherDay: "補記其他日期",
    m_weight: "體重", m_appetite: "胃口", m_activity: "精神", collecting: (n, need) => `正在建立體重基準：${n} / ${need}`, collectingHelp: "連續三天各量一次就夠，之後一週一次。",
    v_none: (m) => `${m}：紀錄還不夠多`, v_noneHelp: "想到的那天點一下就好，沒記的日子會略過。", v_stable: (m) => `${m}穩定`, v_up: (m) => `${m}高於基準`, v_down_weight: (m, d) => `${m}大約從 ${d} 開始慢慢下降`, v_down_tap: (m, d) => `${m}大約從 ${d} 開始經常比平常差`,
    s_down: (d) => `${d} 發出提醒。這代表和平常不同，不是診斷。建議把下方摘要拿給獸醫看。`, s_up: "如果這是新的常態，可以到設定移動基準。", s_stable: (a, b) => `平常範圍 ${a} 到 ${b} kg，由前三次紀錄固定下來。`, s_stableTap: (a, n) => `最近 ${n} 天紀錄中，有 ${a} 天比平常差。`,
    band: "平常範圍（固定）", rolling: "滑動範圍（最近 4 次）", showRolling: "和滑動範圍比較", rollingHelp: "滑動範圍會跟著數值一起下沉，所以緩慢下降很難看出異常。", lessThan: "比平常差", usualOrMore: "跟平常一樣或更好",
    ph_change: (x) => `照片看起來有變化：${x}`, ph_same: "照片沒有持續的變化", ph_wait: "照片：還在等可以比較的照片", ph_hits: (x, a, n) => `最近 ${n} 張可比較的照片，有 ${a} 張${x}。`, ph_care: "照片可能誤導，請用手摸摸看，並對照體重。", ph_sameHelp: (n) => `根據最近 ${n} 張可比較的照片。`, ph_waitHelp: "每個角度的第一張清楚照片會當成基準。光線充足時，從側面和正上方拍最好比較。",
    sign_thinner: "看起來變瘦", sign_rougher_coat: "毛看起來比較亂", sign_narrower_eyes: "眼睛比較瞇", sign_more_hunched: "背比較弓", cmpNone: "這個角度的基準照。", cmpCant: "和基準照的角度或光線差太多，無法比較。", cmpSame: (d) => `和 ${d} 相比沒有明顯差別。`, cmpDiff: (d, x) => `和 ${d} 相比：${x}。`, refPhoto: "基準照", newPhoto: "最近一張", allPhotos: "所有照片",
    refHelp: "過去健康時的體重，知道的話再填。移動基準不會改變它。", scale: "怎麼量體重", scale_pet: "寵物秤或嬰兒秤", scale_held: "抱著貓站上體重計，再減掉自己", baseStart: "基準開始日", baseHelp: "從這天起的體重和照片，會和這段期間一開始的樣子比較。只有真的改變時才移動，例如治療後恢復。", exportHelp: "JSON 格式，不含照片和報告原件。",
    privacy: "照片、錄音和報告會送到 Google Gemini 讀取。使用免費額度時，Google 可能拿內容改善產品。本站不保存錄音。請先遮住報告上的姓名和地址，或改用付費金鑰。",
    m1: "配合真實的生活", m1t: "沒有人會天天替貓量體重、秤食物。MultiGuard 只要一張照片、說幾句話、點兩下，想到的那天再記就好。體重先連續量三天，之後一週一次。基準是固定的，緩慢下降不會把標準一起拉低；每次少一點點會累加，直到不太可能是巧合（CUSUM 管制圖）。",
    m2t: "每週量一次體重，兩種規則都調到半年誤報率 10%，體重每週下降 0.25% 時，固定基準在模擬中 100% 能發現，滑動平均只有 31%。以本站的門檻，每週下降 0.5% 約 6 週後會發現，半年內出現誤報的機率是 22%。", m2c: "模擬資料，每點 20,000 次，量測誤差 0.05 kg。",
    m3t: "模型比較兩張照片時，不會被告知哪張比較新，所以不會偏向「變差了」。單次差異意義不大，最近 5 張可比較的照片裡出現 3 次才會顯示，並把兩張照片並排給你看。它真正的錯誤率還沒量過。臉部照片由模型評分，但研究發現這類模型會低估疼痛，所以任何評分都可以修改。達到量表的標準，或明顯高於牠自己平常的分數時，才會提醒。錄音內容只是先幫你填好，由你確認後才儲存。血檢會讀兩次，一致且沒有異常才直接儲存，有疑問的交給人核對。", e_bad_level: "請選其中一個選項。",
  },
};
export default T;

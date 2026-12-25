// 画面の文言（日本語 / 英語）
// 方針: 文言はすべてこのファイルに集める。HTML には data-t="キー" を書いておき、applyI18n() が差しこむ。
//       HTML に直接書いてある日本語は、JavaScript が動く前の一瞬のための下書き。

const STR = {
  ja: {
    brand: "えがお便",
    tagline: "笑わないと読めない手紙",
    "nav.write": "手紙を書く",
    "foot.lang": "English",

    // --- トップ ---
    "home.h1a": "笑わないと、",
    "home.h1b": "読めない手紙。",
    "home.lead": "相手が笑顔になったときだけ開く手紙を、リンクひとつで送れます。アプリ不要・登録不要・無料。",
    "home.cta": "手紙を書く",
    "home.demo": "まずは開けてみる",
    "home.note": "カメラの映像は、端末の外に出ません",

    "how.title": "しくみ",
    "how.1t": "書く",
    "how.1d": "伝えたいことを書いて、開け方（表情の鍵）を選びます。",
    "how.2t": "送る",
    "how.2d": "できたリンクを LINE や DM で送るだけ。QR コードにして、プレゼントに添えることもできます。",
    "how.3t": "笑うと、開く",
    "how.3d": "相手がカメラに向かって笑うと、AI が表情を読み取って封が開きます。",

    "keys.title": "鍵は 8 種類",
    "keys.lead": "笑顔のほかにも、手紙に合わせて開け方を選べます。",

    "uses.title": "こんなときに",
    "uses.1": "誕生日のお祝いに",
    "uses.2": "面と向かうと照れる「ありがとう」に",
    "uses.3": "笑って受け取ってほしい「ごめんね」に",
    "uses.4": "言えなかった「すき」に",
    "uses.5": "プレゼントやカードに QR を添えて",
    "uses.6": "初笑いで開く年賀状に",

    "safe.title": "安心して使えるように",
    "safe.1t": "映像は端末の中だけ",
    "safe.1d": "表情を読む AI は、あなたのブラウザの中で動きます。カメラの映像は、どこにも送信も保存もされません。",
    "safe.2t": "手紙はリンクの中だけ",
    "safe.2d": "手紙の文章はリンクそのものに入っていて、サーバーには保存されません。",
    "safe.3t": "登録なし・追跡なし",
    "safe.3d": "アカウントも、アクセス解析も、広告もありません。このページが通信できる相手は、ブラウザの仕組み（CSP）で、AI のファイルとフォントの配布元だけにしぼってあります。",
    "safe.4t": "鍵は「遊び」です",
    "safe.4d": "暗号ではないので、くわしい人なら笑わなくても読めてしまいます。パスワードなどの秘密は書かないでください。",

    "faq.title": "よくある質問",
    "faq.q1": "カメラが使えない、使いたくないときは？",
    "faq.a1": "開ける画面の「カメラを使わずに開ける」から、写真を 1 枚撮って開ける方法と、ボタンの長押しで開ける方法を選べます。",
    "faq.q2": "本当に映像は送られていませんか？",
    "faq.a2": "はい。表情の判定は、すべて端末の中で行います。開ける画面で「AI を準備しています」の表示が消えたあとなら、機内モードにしても開封できるので、試してみてください。",
    "faq.q3": "お金はかかりますか？",
    "faq.a3": "かかりません。送るのも開けるのも無料で、登録もいりません。",
    "faq.q4": "送った手紙は、いつまで読めますか？",
    "faq.a4": "リンクが残っているかぎり、ずっと読めます。サーバーに保存していないので、こちらで消すこともできません。",
    "faq.q5": "どの端末で使えますか？",
    "faq.a5": "iPhone の Safari、Android の Chrome、パソコンの Chrome・Edge・Safari・Firefox の、ここ数年のバージョンで動きます。アプリの中のブラウザでカメラが動かないときは、Safari や Chrome で開き直してください。",

    "foot.made": "表情の読み取りに MediaPipe（Google）のモデルを使っています。",
    "foot.code": "ソースコード",

    // --- 書く ---
    "write.title": "手紙を書く",
    "write.to": "だれに",
    "write.toPh": "ゆうき（なくても OK）",
    "write.msg": "手紙",
    "write.msgPh": "伝えたいことを、どうぞ。",
    "write.tpl": "書き出しの例",
    "write.from": "だれから",
    "write.fromPh": "はる（なくても OK）",
    "write.key": "開け方（表情の鍵）",
    "write.theme": "便せん",
    "write.seal": "封をする",
    "write.note": "封をすると、送るためのリンクができます。手紙はリンクの中だけに入り、サーバーには保存されません。",
    "write.empty": "手紙の文章を書いてください",
    "write.replace": "いま書いてある文章を、例文に置きかえますか？",
    "write.preview": "できあがり",

    "theme.0": "生成り", "theme.1": "さくら", "theme.2": "そら",
    "theme.3": "夜空", "theme.4": "お正月", "theme.5": "クリスマス",

    // --- 封ができた ---
    "sealed.title": "封ができました",
    "sealed.lead": "このリンクを送ってください。相手が{cond}と開きます。",
    "sealed.line": "LINE で送る",
    "sealed.x": "X でポスト",
    "sealed.share": "ほかのアプリで送る",
    "sealed.copy": "リンクをコピー",
    "sealed.copied": "コピーしました",
    "sealed.qr": "QR コードにする",
    "sealed.try": "自分で開けてみる",
    "sealed.again": "もう一通書く",
    "sealed.tip": "QR コードを印刷して、プレゼントやカードに貼ることもできます。",
    "qr.title": "QR コード",
    "qr.save": "画像を保存",
    "qr.close": "閉じる",
    "qr.caption": "{cond}と開く手紙",
    "qr.scan": "スマホのカメラで読み取ってね",
    "qr.dense": "文章が長いぶん、QR が細かくなっています。大きめに印刷してください。",

    // --- 届いた ---
    "env.title": "手紙が届いています",
    "env.titleTo": "{to}へ、手紙が届いています",
    "env.from": "{from}より",
    "env.key": "この手紙は「{key}」で開きます",
    "env.open": "カメラをつけて開ける",
    "env.privacy": "映像はこの端末の中だけで処理され、どこにも送信・保存されません",
    "env.alt": "カメラを使わずに開ける",
    "env.date": "{date}に封をされた手紙です",
    "env.demo": "これはお試し用の手紙です",
    "env.own": "あなたが書いた手紙を、お試しで開けます",

    // --- 開ける ---
    "un.loading": "AI を準備しています…",
    "un.loadingNote": "初回だけ 7MB ほど読み込みます",
    "un.camera": "カメラの使用を「許可」してください",
    "un.noFace": "顔を丸の中に入れてね",
    "un.closer": "もう少し近づいてね",
    "un.needTwo": "もうひとり、画面に入ってね",
    "un.good": "いいね、そのまま！",
    "un.winks": "ウインク {n} / {max}",
    "un.cancel": "やめる",
    "un.trouble": "うまくいかないとき",
    "un.sound": "開いたら音で知らせる",
    "un.meter": "えがお度",

    "alt.title": "カメラを使わずに開ける",
    "alt.photo": "写真を撮って開ける",
    "alt.photoD": "表情の写真を 1 枚撮ると開きます。写真は端末の外に出ません。",
    "alt.hold": "長押しで開ける",
    "alt.holdD": "下のボタンを 5 秒間、押しつづけてください。",
    "alt.holdBtn": "押しつづける",
    "alt.close": "閉じる",
    "alt.inapp": "アプリの中のブラウザでは、カメラが使えないことがあります。メニューから「ブラウザで開く」を選ぶと、カメラで開けられます。",
    "alt.denied": "カメラが許可されていません。ブラウザの設定で、このサイトのカメラを「許可」にすると使えます。",
    "alt.none": "カメラが見つかりませんでした。",
    "alt.failed": "カメラを起動できませんでした。",
    "alt.aiFail": "AI を読み込めませんでした。通信環境を確かめて、もう一度試してください。",
    "alt.photoNoFace": "顔が見つかりませんでした。明るい場所で、もう一枚！",
    "alt.photoMore": "おしい！もう少しはっきり、もう一枚！",
    "alt.photoTwo": "ふたりの顔が必要です。もう一枚！",
    "alt.checking": "写真を確認しています…",

    // --- 手紙 ---
    "let.to": "{to}へ",
    "let.from": "{from}より",
    "rep.title": "開封レポート",
    "rep.score": "開封スマイル",
    "rep.pts": "点",
    "rep.time": "{sec} 秒で開封",
    "rep.photo": "写真で開封しました",
    "rep.hold": "長押しで開封しました",
    "rep.share": "結果をシェア",
    "snap.title": "開封の瞬間",
    "snap.note": "この写真は、あなたの端末の中だけにあります。",
    "snap.save": "写真を保存",
    "snap.send": "送り主に見せる",
    "snap.caption": "{date}　えがお便を開封",
    "let.reply": "返事を書く",
    "let.mine": "わたしも誰かに書く",
    "let.write": "手紙を書いてみる",
    "let.about": "えがお便って？",
    "let.back": "送る画面にもどる",

    // --- 共有するときの文 ---
    "share.to": "💌 手紙が届いています。\n{cond}と開きます。",
    "share.toFrom": "💌 {from}から手紙が届いています。\n{cond}と開きます。",
    "share.x": "{cond}と読める手紙を書きました 💌\n#えがお便",
    "share.result": "えがお便を {sec} 秒で開封しました {emoji}\n{line}\n#えがお便",
    "share.resultPlain": "えがお便を開封しました {emoji}\n#えがお便",
    "share.snap": "開けたよ！{emoji}",
    "card.opened": "{sec} 秒で開封",
    "card.foot": "笑わないと読めない手紙",

    // --- エラー ---
    "err.brokenT": "リンクが途中で切れているようです",
    "err.brokenD": "送ってくれた人に、もう一度リンクを送ってもらってください。",
    "err.versionT": "新しい形式の手紙です",
    "err.versionD": "ページを再読み込みしてから、もう一度開いてください。",
    "err.home": "トップへ",

    // --- 鍵 ---
    "key.smile.name": "えがお",
    "key.smile.short": "にっこり笑う",
    "key.smile.how": "カメラに向かって、にっこり笑ってね",
    "key.smile.cond": "笑顔になる",
    "key.laugh.name": "大笑い",
    "key.laugh.short": "口を開けて笑う",
    "key.laugh.how": "口を開けて、あははと笑ってね",
    "key.laugh.cond": "大笑いする",
    "key.laugh.done": "いい笑いっぷりでした",
    "key.wink.name": "ウインク",
    "key.wink.short": "ウインクを 3 回",
    "key.wink.how": "ウインクを 3 回してね",
    "key.wink.cond": "ウインクを 3 回する",
    "key.wink.done": "ウインク 3 回、おみごと",
    "key.surprise.name": "びっくり顔",
    "key.surprise.short": "口を大きく開ける",
    "key.surprise.how": "口を大きく開けて、びっくり顔をしてね",
    "key.surprise.cond": "びっくり顔をする",
    "key.surprise.done": "みごとなびっくり顔でした",
    "key.kiss.name": "ちゅー",
    "key.kiss.short": "口をとがらせる",
    "key.kiss.how": "口をとがらせて、ちゅーの顔をしてね",
    "key.kiss.cond": "ちゅーの顔をする",
    "key.kiss.done": "ちゅー、届きました",
    "key.sleep.name": "目をつぶる",
    "key.sleep.short": "3 秒、目を閉じる",
    "key.sleep.how": "目を閉じて、ゆっくり 3 つ数えてね",
    "key.sleep.cond": "目を 3 秒つぶる",
    "key.sleep.done": "3 秒、ちゃんと目を閉じられました",
    "key.hen.name": "変顔",
    "key.hen.short": "思いきり変な顔",
    "key.hen.how": "思いきり変な顔をしてね（大きく口を開けて舌を出す・口を横にずらす・片目つぶり など）",
    "key.hen.cond": "変顔をする",
    "key.hen.done": "すばらしい変顔でした",
    "key.two.name": "ふたりで",
    "key.two.short": "ふたりで笑う",
    "key.two.how": "ふたりで画面に入って、いっしょに笑ってね",
    "key.two.cond": "ふたりで一緒に笑う",
    "key.two.done": "ふたりの笑顔がそろいました",

    // --- 笑顔のタイプ ---
    "type.sun.name": "太陽スマイル",
    "type.sun.desc": "口を開けて全力で笑う、まわりまで明るくする笑顔。",
    "type.bloom.name": "満開スマイル",
    "type.bloom.desc": "口角がしっかり上がった、にっこり満開の笑顔。",
    "type.eyes.name": "目で笑うスマイル",
    "type.eyes.desc": "口だけでなく、目もとまで笑っている笑顔。",
    "type.shy.name": "はにかみスマイル",
    "type.shy.desc": "ひかえめで、じわっと伝わるやさしい笑顔。",
    "type.oneSide.name": "いたずらスマイル",
    "type.oneSide.desc": "片方の口角がきゅっと上がる、いたずらっぽい笑顔。",
    "type.instant.name": "瞬間スマイル",
    "type.instant.desc": "封を見たとたんに笑えた、反射神経のいい笑顔。",

    // --- 書き出しの例 ---
    "tpl.birthday.label": "誕生日",
    "tpl.birthday.text": "お誕生日おめでとう！\nこの一年も、たくさん笑って過ごせますように。",
    "tpl.thanks.label": "ありがとう",
    "tpl.thanks.text": "いつもありがとう。\n面と向かうと照れるので、手紙にしました。",
    "tpl.sorry.label": "ごめんね",
    "tpl.sorry.text": "この前はごめんね。\n笑って許してもらえたら、うれしいです。",
    "tpl.love.label": "すき",
    "tpl.love.text": "あのね。\nあなたの笑った顔が、いちばん好きです。",
    "tpl.cheer.label": "がんばれ",
    "tpl.cheer.text": "がんばってるの、ちゃんと知ってるよ。\n無理しすぎず、いこうね。",
    "tpl.rest.label": "おつかれさま",
    "tpl.rest.text": "今日もおつかれさま。\nまずは深呼吸して、にっこりしてね。",
    "tpl.xmas.label": "クリスマス",
    "tpl.xmas.text": "メリークリスマス！\nすてきな夜になりますように。",
    "tpl.newyear.label": "あけおめ",
    "tpl.newyear.text": "あけましておめでとう！\n今年の初笑い、いただきました。\n今年もよろしくね。",

    // --- お試し用の手紙 ---
    "demo.to": "あなた",
    "demo.from": "えがお便",
    "demo.msg": "ようこそ、えがお便へ。\n\nいまの笑顔、すてきでした。\nこの手紙が開いたのは、あなたが笑ってくれたからです。\n\n次は、あなたの大切な人を笑顔にする番です。",
  },

  en: {
    brand: "Egao Mail",
    tagline: "Letters that only open with a smile",
    "nav.write": "Write a letter",
    "foot.lang": "日本語",

    "home.h1a": "A letter that only",
    "home.h1b": "opens when you smile.",
    "home.lead": "Send a letter by link that stays sealed until the other person smiles. No app, no sign-up, free.",
    "home.cta": "Write a letter",
    "home.demo": "Try opening one",
    "home.note": "Your camera feed never leaves your device",

    "how.title": "How it works",
    "how.1t": "Write",
    "how.1d": "Write your message and pick how it opens — the expression “key”.",
    "how.2t": "Send",
    "how.2d": "Send the link by chat or DM. Or turn it into a QR code and tuck it in with a gift.",
    "how.3t": "Smile to open",
    "how.3d": "When they smile at the camera, on-device AI reads the expression and breaks the seal.",

    "keys.title": "Eight ways to open",
    "keys.lead": "A smile is the classic. Pick whichever fits your letter.",

    "uses.title": "Made for moments like",
    "uses.1": "A birthday wish",
    "uses.2": "A thank-you that's hard to say out loud",
    "uses.3": "An apology you hope they'll smile at",
    "uses.4": "The thing you never quite said",
    "uses.5": "A QR code on a gift tag or card",
    "uses.6": "A New Year's card opened by the first smile of the year",

    "safe.title": "Built to be trusted",
    "safe.1t": "Video stays on the device",
    "safe.1d": "The AI that reads expressions runs inside your browser. Camera frames are never uploaded or stored.",
    "safe.2t": "The letter lives in the link",
    "safe.2d": "The text is packed into the link itself. Nothing is saved on a server.",
    "safe.3t": "No accounts, no tracking",
    "safe.3d": "No sign-up, no analytics, no ads. A browser-enforced policy (CSP) limits what this page can talk to: only the hosts that serve the AI files and fonts.",
    "safe.4t": "The lock is for fun",
    "safe.4d": "It isn't encryption — someone technical could read the letter without smiling. Don't put passwords or secrets in it.",

    "faq.title": "FAQ",
    "faq.q1": "What if I can't, or don't want to, use the camera?",
    "faq.a1": "On the opening screen choose “Open without the camera”. You can take a single photo instead, or just press and hold a button.",
    "faq.q2": "Is the video really not sent anywhere?",
    "faq.a2": "Really. Expressions are judged entirely on your device. Once “Getting the AI ready” disappears from the opening screen, you can switch to airplane mode and the letter will still open — try it.",
    "faq.q3": "Does it cost anything?",
    "faq.a3": "No. Sending and opening are free, with no sign-up.",
    "faq.q4": "How long can a letter be read?",
    "faq.a4": "As long as the link exists. Nothing is stored on a server, so we couldn't delete it even if we wanted to.",
    "faq.q5": "Which devices work?",
    "faq.a5": "Recent versions of Safari on iPhone, Chrome on Android, and Chrome, Edge, Safari or Firefox on a computer. If the camera won't start inside another app's browser, reopen the link in Safari or Chrome.",

    "foot.made": "Expression reading uses Google's MediaPipe model.",
    "foot.code": "Source code",

    "write.title": "Write a letter",
    "write.to": "To",
    "write.toPh": "Their name (optional)",
    "write.msg": "Letter",
    "write.msgPh": "Say what you want to say.",
    "write.tpl": "Starters",
    "write.from": "From",
    "write.fromPh": "Your name (optional)",
    "write.key": "How it opens",
    "write.theme": "Paper",
    "write.seal": "Seal it",
    "write.note": "Sealing creates a link to send. The letter lives only inside that link — nothing is stored on a server.",
    "write.empty": "Write something first",
    "write.replace": "Replace what you've written with this starter?",
    "write.preview": "Preview",

    "theme.0": "Cream", "theme.1": "Sakura", "theme.2": "Sky",
    "theme.3": "Night", "theme.4": "New Year", "theme.5": "Christmas",

    "sealed.title": "Sealed",
    "sealed.lead": "Send this link. It opens when they {cond}.",
    "sealed.line": "Send on LINE",
    "sealed.x": "Post on X",
    "sealed.share": "Share…",
    "sealed.copy": "Copy link",
    "sealed.copied": "Copied",
    "sealed.qr": "Make a QR code",
    "sealed.try": "Open it yourself",
    "sealed.again": "Write another",
    "sealed.tip": "Print the QR code and stick it on a gift or a card.",
    "qr.title": "QR code",
    "qr.save": "Save image",
    "qr.close": "Close",
    "qr.caption": "A letter that opens when you {cond}",
    "qr.scan": "Scan with your phone camera",
    "qr.dense": "A longer letter makes a denser QR code. Print it large.",

    "env.title": "You've got a letter",
    "env.titleTo": "A letter for {to}",
    "env.from": "From {from}",
    "env.key": "This letter opens with: {key}",
    "env.open": "Turn on camera to open",
    "env.privacy": "Video is processed only on this device. Nothing is uploaded or saved.",
    "env.alt": "Open without the camera",
    "env.date": "Sealed on {date}",
    "env.demo": "This is a sample letter",
    "env.own": "Trying out the letter you wrote",

    "un.loading": "Getting the AI ready…",
    "un.loadingNote": "First time only: about 7 MB to load",
    "un.camera": "Please allow camera access",
    "un.noFace": "Bring your face into the circle",
    "un.closer": "Come a little closer",
    "un.needTwo": "Get one more person in the frame",
    "un.good": "Yes — hold it!",
    "un.winks": "Winks: {n} / {max}",
    "un.cancel": "Cancel",
    "un.trouble": "Having trouble?",
    "un.sound": "Chime when it opens",
    "un.meter": "Smile level",

    "alt.title": "Open without the camera",
    "alt.photo": "Take a photo instead",
    "alt.photoD": "Take one photo of the expression. The photo stays on your device.",
    "alt.hold": "Press and hold",
    "alt.holdD": "Keep the button pressed for five seconds.",
    "alt.holdBtn": "Hold to open",
    "alt.close": "Close",
    "alt.inapp": "In-app browsers sometimes block the camera. Choose “Open in browser” from the menu to use it.",
    "alt.denied": "Camera access is blocked. Allow the camera for this site in your browser settings to use it.",
    "alt.none": "No camera was found.",
    "alt.failed": "The camera couldn't start.",
    "alt.aiFail": "The AI couldn't load. Check your connection and try again.",
    "alt.photoNoFace": "Couldn't find a face. Try again somewhere brighter!",
    "alt.photoMore": "So close! A bit more, and one more shot!",
    "alt.photoTwo": "This one needs two faces. One more shot!",
    "alt.checking": "Checking the photo…",

    "let.to": "Dear {to},",
    "let.from": "— {from}",
    "rep.title": "Opening report",
    "rep.score": "Opening smile",
    "rep.pts": "pts",
    "rep.time": "Opened in {sec}s",
    "rep.photo": "Opened with a photo",
    "rep.hold": "Opened by press-and-hold",
    "rep.share": "Share result",
    "snap.title": "The moment it opened",
    "snap.note": "This photo exists only on your device.",
    "snap.save": "Save photo",
    "snap.send": "Show the sender",
    "snap.caption": "{date} · opened an Egao Mail",
    "let.reply": "Write back",
    "let.mine": "Write one of my own",
    "let.write": "Write a letter",
    "let.about": "What is Egao Mail?",
    "let.back": "Back to sending",

    "share.to": "💌 You've got a letter.\nIt only opens when you {cond}.",
    "share.toFrom": "💌 {from} sent you a letter.\nIt only opens when you {cond}.",
    "share.x": "I wrote a letter that only opens when you {cond} 💌\n#EgaoMail",
    "share.result": "Opened an Egao Mail in {sec}s {emoji}\n{line}\n#EgaoMail",
    "share.resultPlain": "I opened an Egao Mail {emoji}\n#EgaoMail",
    "share.snap": "Opened it! {emoji}",
    "card.opened": "Opened in {sec}s",
    "card.foot": "Letters that only open with a smile",

    "err.brokenT": "This link looks cut off",
    "err.brokenD": "Ask the sender to send the link again.",
    "err.versionT": "This letter uses a newer format",
    "err.versionD": "Reload the page, then open the link again.",
    "err.home": "Home",

    "key.smile.name": "a smile",
    "key.smile.short": "Just smile",
    "key.smile.how": "Smile at the camera",
    "key.smile.cond": "smile",
    "key.laugh.name": "a big laugh",
    "key.laugh.short": "Laugh out loud",
    "key.laugh.how": "Open your mouth and laugh",
    "key.laugh.cond": "laugh out loud",
    "key.laugh.done": "Now that was a laugh",
    "key.wink.name": "three winks",
    "key.wink.short": "Wink three times",
    "key.wink.how": "Wink three times",
    "key.wink.cond": "wink three times",
    "key.wink.done": "Three winks. Smooth.",
    "key.surprise.name": "a surprised face",
    "key.surprise.short": "Open your mouth wide",
    "key.surprise.how": "Open your mouth wide, like you're shocked",
    "key.surprise.cond": "make a surprised face",
    "key.surprise.done": "A very convincing gasp",
    "key.kiss.name": "a kissy face",
    "key.kiss.short": "Pucker up",
    "key.kiss.how": "Pucker up like a kiss",
    "key.kiss.cond": "make a kissy face",
    "key.kiss.done": "Kiss received",
    "key.sleep.name": "closed eyes",
    "key.sleep.short": "Close your eyes for 3 s",
    "key.sleep.how": "Close your eyes and count slowly to three",
    "key.sleep.cond": "keep both eyes closed for 3 seconds",
    "key.sleep.done": "Three seconds, eyes closed. Well done.",
    "key.hen.name": "a silly face",
    "key.hen.short": "Pull your silliest face",
    "key.hen.how": "Make your silliest face (mouth wide open with your tongue out, a twisted mouth, a wink…)",
    "key.hen.cond": "make a silly face",
    "key.hen.done": "A truly excellent silly face",
    "key.two.name": "two smiles",
    "key.two.short": "Smile together",
    "key.two.how": "Get two faces in the frame and smile together",
    "key.two.cond": "smile together with someone",
    "key.two.done": "Two smiles, perfectly in sync",

    "type.sun.name": "Sunshine smile",
    "type.sun.desc": "Wide open and all in — the kind that lights up a room.",
    "type.bloom.name": "Full-bloom smile",
    "type.bloom.desc": "Corners all the way up. A textbook beaming smile.",
    "type.eyes.name": "Smiling eyes",
    "type.eyes.desc": "Not just the mouth — your eyes were smiling too.",
    "type.shy.name": "Shy smile",
    "type.shy.desc": "Small and gentle, the kind that sneaks up on you.",
    "type.oneSide.name": "Mischief smile",
    "type.oneSide.desc": "One corner goes up first. Slightly up to something.",
    "type.instant.name": "Instant smile",
    "type.instant.desc": "You were smiling before the seal knew what hit it.",

    "tpl.birthday.label": "Birthday",
    "tpl.birthday.text": "Happy birthday!\nHere's to a year with a lot more of that smile.",
    "tpl.thanks.label": "Thank you",
    "tpl.thanks.text": "Thank you, for everything.\nIt felt easier to write it down than to say it.",
    "tpl.sorry.label": "Sorry",
    "tpl.sorry.text": "I'm sorry about the other day.\nIf you can smile and forgive me, that would mean a lot.",
    "tpl.love.label": "I like you",
    "tpl.love.text": "So, here it is.\nYour smile is my favorite thing.",
    "tpl.cheer.label": "You've got this",
    "tpl.cheer.text": "I see how hard you're working.\nDon't forget to breathe. You've got this.",
    "tpl.rest.label": "Long day",
    "tpl.rest.text": "You made it through today.\nTake a breath, and keep that smile.",
    "tpl.xmas.label": "Christmas",
    "tpl.xmas.text": "Merry Christmas!\nHope tonight is a good one.",
    "tpl.newyear.label": "New Year",
    "tpl.newyear.text": "Happy New Year!\nI just got your first smile of the year.\nHere's to a good one.",

    "demo.to": "you",
    "demo.from": "Egao Mail",
    "demo.msg": "Welcome to Egao Mail.\n\nThat was a lovely smile.\nThis letter opened because you smiled — nothing else would have done it.\n\nNow it's your turn to make someone smile.",
  },
};

export const LANGS = Object.keys(STR);
export const DICT = STR;   // テストから、日本語と英語のキーがそろっているか確かめるために公開する

const STORAGE_KEY = "egao-lang";
let lang = detect();

function detect() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && STR[saved]) return saved;
  } catch {
    // プライベートブラウズなどで localStorage が使えなくても、そのまま続ける
  }
  const nav = (typeof navigator !== "undefined" && navigator.language) || "ja";
  return nav.toLowerCase().startsWith("ja") ? "ja" : "en";
}

export function getLang() {
  return lang;
}

export function setLang(next) {
  if (!STR[next]) return;
  lang = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // 保存できなくても、この画面のあいだは切り替わる
  }
}

// t("env.titleTo", { to: "ゆうき" }) → "ゆうきへ、手紙が届いています"
export function t(key, vars) {
  let s = STR[lang][key] ?? STR.ja[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split("{" + k + "}").join(String(v));
  return s;
}

// HTML に書いた data-t / data-t-ph / data-t-aria を、いまの言語の文言で埋める
export function applyI18n(root = document) {
  document.documentElement.lang = lang;
  for (const el of root.querySelectorAll("[data-t]")) el.textContent = t(el.dataset.t);
  for (const el of root.querySelectorAll("[data-t-ph]")) el.placeholder = t(el.dataset.tPh);
  for (const el of root.querySelectorAll("[data-t-aria]")) el.setAttribute("aria-label", t(el.dataset.tAria));
}

export function formatDate(date) {
  return date.toLocaleDateString(lang === "ja" ? "ja-JP" : "en-US", { year: "numeric", month: lang === "ja" ? "long" : "short", day: "numeric" });
}

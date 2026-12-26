// Coaches screen data. The screen renders whatever is in COACHES_DATA.
// Real data from the coaches research, as of 14 Dec 2026. PLACEHOLDER = true would show a sample-data banner.
export type Risk = 'high' | 'medium' | 'low' | 'none';
export type CoachEntry = {
    club: string;
    coach: string;
    nationality: string;
    since: string;
    style: string;
    career: string | string[];
    leaving_risk: Risk;
    leaving_note?: string;
    sources?: string[];
};
export type AvailableCoach = {
    name: string;
    nationality: string;
    why_known: string;
    last_club?: string;
    sources?: string[];
};
export type LinkedCoach = { coach: string; club: string; note: string; sources?: string[] };
export type CoachesData = { coaches: CoachEntry[]; available: AvailableCoach[]; linked: LinkedCoach[] };

export const PLACEHOLDER = false;

export const COACHES_DATA: CoachesData = {
 "coaches": [
  {
   "club": "بيراميدز",
   "coach": "رولاني موكوينا",
   "nationality": "جنوب أفريقي",
   "since": "يوليو 2026",
   "style": "فريقه بيبني من الخلف على الاستحواذ، وبضغط مبكر أول ما الكورة تروح، وتحولات سريعة. بيراميدز معاه بقت مجموعة كل لاعب عارف دوره، وده اللي خلاه يكسب أول 10 ماتشات.",
   "career": [
    "بيراميدز (يوليو 2026 – الآن)",
    "الاتحاد الليبي (2026)",
    "مولودية الجزائر (2025–2026) — كأس السوبر الجزائري 2025",
    "الوداد المغربي (2024–2025)",
    "ماميلودي صن داونز (2022–2024) — 3 ألقاب دوري جنوب أفريقي والدوري الأفريقي 2023"
   ],
   "leaving_risk": "none",
   "leaving_note": "",
   "sources": [
    "https://www.stadium90.com/2026/12/mokwenas-pyramids-unbeatable-team.html",
    "https://www.masrawy.com/sports/sports_news/details/2026/12/1/3087691/",
    "https://ar.wikipedia.org/wiki/رولاني_موكوينا"
   ]
  },
  {
   "club": "الأهلي",
   "coach": "سامي قمصان",
   "nationality": "مصري",
   "since": "نوفمبر 2026",
   "style": "بيدور على جرأة هجومية أكتر وطرق متنوعة للوصول للمرمى، بيلعب 4-1-4-1 وبيفعّل الأطراف ويسيب وسط الملعب يطلع. لسه بيشتغل على اللمسة الأخيرة قدام الفرق اللي بتقفل.",
   "career": [
    "الأهلي (نوفمبر 2026 – الآن، مستمر حتى نهاية الموسم)",
    "المقاولون العرب (أكتوبر 2025 – نوفمبر 2026)",
    "مدرب عام ومساعد في الأهلي لسنين مع موسيماني وكولر",
    "مساعد في حرس الحدود والشرقية"
   ],
   "leaving_risk": "low",
   "leaving_note": "في انتقادات ليه من بعض الجمهور، لكن الأهلي أعلن استمراره حتى نهاية الموسم في 11 ديسمبر 2026 وقفل ملف المدرب الأجنبي في 12 ديسمبر 2026.",
   "sources": [
    "https://www.alahlyegypt.com/ar/news/article/سامي-قمصان-مديرا-فنيا-للأهلي-حتى-نهاية-الموسم",
    "https://www.youm7.com/story/2026/12/12/7651142",
    "https://www.365scores.com/ar/news/magazine/4-دلالات-فنية-واضحة-كيف-غير-سامي-قمصان-ش/",
    "https://www.filgoal.com/articles/514732",
    "https://www.elbalad.news/7213493"
   ]
  },
  {
   "club": "الزمالك",
   "coach": "معتمد جمال",
   "nationality": "مصري",
   "since": "يناير 2026",
   "style": "ضغط على المنافس وتحولات سريعة بين الدفاع والهجوم، مع تنظيم بيقلل المساحات قدام الخصم.",
   "career": [
    "الزمالك (يناير 2026 – الآن) — لقب الدوري المصري 2025-2026",
    "مدرب عام في الزمالك (2007 و2008 و2018) — كأس مصر",
    "منتخب مصر للشباب (2017) — الصعود لأمم أفريقيا"
   ],
   "leaving_risk": "low",
   "leaving_note": "عرض من نادي عربي بضعف راتبه رفضه في 6 ديسمبر 2026، والإدارة أكدت استمراره في 11 ديسمبر 2026.",
   "sources": [
    "https://www.elbalad.news/6893766",
    "https://one3.news/395188",
    "https://www.alarabiya.net/sport/2026/12/11/",
    "https://www.masrawy.com/sports/sports_news/details/2026/11/29/3086465/",
    "https://ar.wikipedia.org/wiki/معتمد_جمال"
   ]
  },
  {
   "club": "سيراميكا كليوباترا",
   "coach": "مؤمن سليمان",
   "nationality": "مصري",
   "since": "نوفمبر 2026",
   "style": "بيقول إنه مش هيغيّر أسلوب لعبه، وبيشتغل على القوام اللي سيبه علي ماهر. لسه بيدور على أول فوز في الدوري بعد خسارة وتعادل.",
   "career": [
    "سيراميكا كليوباترا (نوفمبر 2026 – الآن)",
    "الكرمة العراقي (كان متصدر الدوري العراقي)",
    "الشرطة العراقي والقوة الجوية والاتحاد والأهلي الليبي",
    "الزمالك (2016)",
    "سموحة والمقاصة وبتروجت والنجوم والإنتاج الحربي"
   ],
   "leaving_risk": "none",
   "leaving_note": "",
   "sources": [
    "https://www.youm7.com/story/2026/11/12/7615460",
    "https://koraplus.com/article/138606/",
    "https://cleopatrafootballclub.com/",
    "https://www.youm7.com/story/2026/12/11/7650564"
   ]
  },
  {
   "club": "زد",
   "coach": "محمد شوقي",
   "nationality": "مصري",
   "since": "يونيو 2025",
   "style": "بيبني الهجمة من الخلف، وبيكثّف لاعيبة جوه منطقة الجزاء (٤ لاعيبة) — المحللين بيقولوا إن ده بيعمل فرص كتير بس مش دايماً بينفع.",
   "career": [
    "زد (يونيو 2025 – الآن)",
    "نائب المدير الرياضي في الأهلي",
    "مساعد في الأهلي مع كولر وعماد النحاس",
    "مساعد منتخب مصر مع كيروش"
   ],
   "leaving_risk": "low",
   "leaving_note": "تقارير في 14 سبتمبر و28 أكتوبر و1 نوفمبر 2026 إنه مطلوب للمنتخب الأوليمبي، وإدارة زد نفت وقالت إنها متمسكة بيه.",
   "sources": [
    "https://www.newsroom.info/95943",
    "https://www.youm7.com/story/2026/10/28/7597144",
    "https://www.dostor.org/5700976",
    "https://www.daily8.com/article/d8_900dd5188d29fc77d9cd5f02adac64f35e864e27b22007bf825a8105b01e4db4",
    "https://www.egyptscore.net/"
   ]
  },
  {
   "club": "الاتحاد السكندري",
   "coach": "حمزة الجمل",
   "nationality": "مصري",
   "since": "يوليو 2026",
   "style": "تكتيك متوازن بين الدفاع والهجوم، وبيراهن على لاعيبة الوسط الهجومية اللي بتسجل.",
   "career": [
    "الاتحاد السكندري (يوليو 2026 – الآن) — الفريق في المركز السادس"
   ],
   "leaving_risk": "low",
   "leaving_note": "تقارير 28 نوفمبر – 3 ديسمبر 2026 إن الإسماعيلي عايزه، ورئيس الاتحاد قال مفيش عرض رسمي وإنهم مش هيمنعوه لو جه عرض، والإسماعيلي عيّن أيمن الجمل في 12 ديسمبر 2026.",
   "sources": [
    "https://www.itthadalexsc.com/",
    "https://gate.ahram.org.eg/Massai/News/5968141.aspx",
    "https://sisi.news/ar/news/1906-",
    "https://www.elbalad.news/7197166",
    "https://www.elbalad.news/7210709"
   ]
  },
  {
   "club": "المقاولون العرب",
   "coach": "طلعت محرم",
   "nationality": "مصري",
   "since": "نوفمبر 2026",
   "style": "لسه مفيش تقارير تفصيلية عن أسلوبه في الممتاز — دي أول تجربة ليه مدير فني، والإدارة اعتمدت عليه لأنه من أبناء النادي وكان شغال أدوار فنية جوه جهاز سامي قمصان.",
   "career": [
    "المقاولون العرب (نوفمبر 2026 – الآن)",
    "أدوار فنية ومدير كرة داخل جهاز المقاولون العرب"
   ],
   "leaving_risk": "none",
   "leaving_note": "",
   "sources": [
    "https://www.youm7.com/story/2026/11/25/7632249",
    "https://www.shorouknews.com/news/view.aspx?cdate=25112026&id=f09a7525-af12-4e08-8351-dac54616ce46",
    "https://www.almasryalyoum.com/news/details/4420351",
    "https://manhom.com/شخصيات/طلعت-محرم/"
   ]
  },
  {
   "club": "البنك الأهلي",
   "coach": "أيمن الرمادي",
   "nationality": "مصري",
   "since": "سبتمبر 2025",
   "style": "مرونة تكتيكية عالية وبيغيّر طريقة اللعب أكتر من مرة جوه الماتش، وبيستغل إمكانيات لاعبيه هجومياً.",
   "career": [
    "البنك الأهلي (سبتمبر 2025 – الآن)",
    "الزمالك (مايو–يونيو 2025) — كأس مصر 2024-25",
    "سيراميكا كليوباترا (2023–2025) — كأس الرابطة المصرية",
    "أسوان (2022–2023)",
    "سنين طويلة في الإمارات: عجمان ودبي والشارقة والظفرة واتحاد كلباء وحتا"
   ],
   "leaving_risk": "low",
   "leaving_note": "كلام عن رحيله في نوفمبر 2026، ورئيس النادي نفاه وقال مفيش نية لتغييره (4 نوفمبر 2026).",
   "sources": [
    "https://ar.wikipedia.org/wiki/أيمن_الرمادي",
    "https://www.masrtimes.com/772951",
    "https://www.maspero.eg/radio/2026/05/04/951052/"
   ]
  },
  {
   "club": "مودرن سبورت",
   "coach": "محمد أمين بن هاشم",
   "nationality": "مغربي",
   "since": "يونيو 2026",
   "style": "بيحب الضغط العالي على الخصم وحرمانه من الاستحواذ، بس الفريق عانى بدنياً في تنفيذ الفكرة قدام الأهلي.",
   "career": [
    "مودرن سبورت (يونيو 2026 – الآن)",
    "الوداد المغربي (أبريل 2025 – 2026)",
    "نهضة الزمامرة وشباب المحمدية والفتح الرباطي وجمعية سلا"
   ],
   "leaving_risk": "low",
   "leaving_note": "الزمالك كلّمه في أكتوبر 2026 وهو اعتذر وفضّل يكمّل في مودرن (20 أكتوبر 2026).",
   "sources": [
    "https://www.youm7.com/story/2026/6/15/7448802",
    "https://www.sport7.ma/",
    "https://wydad.net/coach/mohamed-amine-benhachem/?lang=ar",
    "https://www.365scores.com/ar/football/player/amine-benhachem-88550",
    "https://www.almasrymedia.com/article/news-20261029-50021b85-179329921230"
   ]
  },
  {
   "club": "سموحة",
   "coach": "أحمد عبد العزيز",
   "nationality": "مصري",
   "since": "يونيو 2025",
   "style": "بيحضّر خطة على مقاس الخصم، وبيراهن على التحولات الهجومية والمساحات ورا الدفاع، وبيغيّر طريقة اللعب بين الشوطين.",
   "career": [
    "سموحة (يونيو 2025 – الآن) — جدّد عقده في أبريل 2026"
   ],
   "leaving_risk": "none",
   "leaving_note": "",
   "sources": [
    "https://www.yallakora.com/egyptian-league/2935/news/512610/",
    "https://www.youm7.com/story/2026/4/8/7371002",
    "https://www.cairo24.com/2547938",
    "https://www.maspero.eg/sport/2026/09/14/989323/"
   ]
  },
  {
   "club": "المصري البورسعيدي",
   "coach": "نبيل الكوكي",
   "nationality": "تونسي",
   "since": "نوفمبر 2026",
   "style": "بيدرس الخصم بالتفصيل وبيجهّز الخطة على نقاط ضعفه، ومبدأه إن مفيش مكان محجوز في التشكيل.",
   "career": [
    "المصري البورسعيدي (نوفمبر 2026 – الآن) — ولاية ثانية",
    "المصري البورسعيدي (2025–2026) — تأهل لكأس الكونفدرالية",
    "وفاق سطيف الجزائري",
    "شباب بلوزداد الجزائري",
    "البنزرتي والأفريقي والملعب التونسي والصفاقسي"
   ],
   "leaving_risk": "none",
   "leaving_note": "",
   "sources": [
    "https://www.aljazeera.net/sport/2026/11/1/",
    "https://www.youm7.com/story/2026/11/1/7601281",
    "https://www.almasryalyoum.com/news/details/3483283",
    "https://www.youm7.com/story/2026/12/14/7654451",
    "https://www.filgoal.com/articles/507871"
   ]
  },
  {
   "club": "غزل المحلة",
   "coach": "خالد جلال",
   "nationality": "مصري",
   "since": "سبتمبر 2026",
   "style": "اشتغل على الجانب النفسي أكتر من الفني في أول ماتش، ودرّب الفريق على غلق مفاتيح اللعب على الأطراف وبالعمق والهجمة المرتدة.",
   "career": [
    "غزل المحلة (سبتمبر 2026 – الآن)",
    "الزمالك (لاعب 1986–1995، ومساعد مدرب 2017)",
    "الشرقية ومنتخب السويس وبيراميدز وزد والشرقية للدخان"
   ],
   "leaving_risk": "none",
   "leaving_note": "",
   "sources": [
    "https://www.youm7.com/story/2026/9/11/7543289",
    "https://ghazlelmahalla.com/",
    "https://ar.wikipedia.org/wiki/خالد_جلال_(مدرب_كرة_قدم)",
    "https://www.zamalektoday.com/index.php?go=news&more=186765"
   ]
  },
  {
   "club": "وادي دجلة",
   "coach": "مصطفى شبيطة",
   "nationality": "مصري",
   "since": "سبتمبر 2026",
   "style": "بيحافظ على الاستحواذ وطريقة لعبه حتى قدام الفرق الكبيرة، وقال إنهم قرروا ميبصّروش يغيّروا طريقتهم قدام الزمالك.",
   "career": [
    "وادي دجلة (سبتمبر 2026 – الآن)",
    "كان المدرب العام في وادي دجلة"
   ],
   "leaving_risk": "low",
   "leaving_note": "الإدارة فكرت تجيب الفرنسي ألكسندر لافيتي وتراجعت وأكدت استمراره (11 أكتوبر 2026).",
   "sources": [
    "https://www.youm7.com/story/2026/9/11/7542898",
    "https://www.youm7.com/story/2026/10/12/7575789",
    "https://gate.ahram.org.eg/daily/News/205708/6/1029198/",
    "https://www.dailymotion.com/video/x9prq86"
   ]
  },
  {
   "club": "طلائع الجيش",
   "coach": "جمعة مشهور",
   "nationality": "مصري",
   "since": "نوفمبر 2025",
   "style": "بيركز على التمركز الدفاعي وتقليل الأخطاء، وبيحذر لاعبيه من الأخطاء اللي ضيّعت نقاط.",
   "career": [
    "طلائع الجيش (نوفمبر 2025 – الآن)"
   ],
   "leaving_risk": "none",
   "leaving_note": "",
   "sources": [
    "https://www.filgoal.com/articles/516737",
    "https://www.youm7.com/story/2026/1/27/7283256",
    "https://www.filgoal.com/players/2757"
   ]
  },
  {
   "club": "القناة",
   "coach": "عبد الناصر محمد",
   "nationality": "مصري",
   "since": "ديسمبر 2024",
   "style": "بيعتمد على الانضباط والروح أكتر من الأفكار المعقدة — هو نفسه قال إن ده سر صعود القناة للممتاز.",
   "career": [
    "القناة (ديسمبر 2024 – الآن) — صعد بيهم للممتاز متصدراً دوري المحترفين بـ75 نقطة"
   ],
   "leaving_risk": "low",
   "leaving_note": "أنباء عن رحيله بعد الخسارة من إنبي 3-1، وإدارة القناة نفت وقالت إنه مستمر (31 أكتوبر 2026).",
   "sources": [
    "https://www.efa.com.eg/ar/أندية/القناة/",
    "https://www.cairo24.com/2399428",
    "https://sport.elwatannews.com/ar/1/1/1320547/",
    "https://www.yallakora.com/egyptian-league/2977/news/546800/"
   ]
  },
  {
   "club": "الشرقية إنبي",
   "coach": "محمد بركات",
   "nationality": "مصري",
   "since": "مايو 2026",
   "style": "إنبي معاه بتقفل المساحات وتستحمل استحواذ الخصم وتستغل الفرص القليلة (كسبوا سيراميكا 1-0 رغم استحواذ الضيوف).",
   "career": [
    "الشرقية إنبي (مايو 2026 – الآن)"
   ],
   "leaving_risk": "low",
   "leaving_note": "قدّم استقالته بعد خسارة 3-0 من المقاولون في 19 أكتوبر 2026، والإدارة واللاعبين رفضوا وتمسكوا بيه.",
   "sources": [
    "https://www.filgoal.com/articles/539733",
    "https://instakora.com/coaches/194/mohamed-barakat",
    "https://radarmisr.com/article/تقرير-مباراه-انبي-وسيراميكا-كليوباترا-25-11-2026"
   ]
  },
  {
   "club": "منتخب السويس بتروجت",
   "coach": "أحمد عبد الرؤوف",
   "nationality": "مصري",
   "since": "ديسمبر 2026",
   "style": "لسه مفيش وصف تكتيكي متاح — أول ماتش ليه مع الفريق 14 ديسمبر 2026 قدام زد، وعقده لموسم ونصف.",
   "career": [
    "بتروجت (ديسمبر 2026 – الآن)",
    "الزمالك (مدير فني مؤقت من أكتوبر 2025، وقاد الفريق 9 ماتشات)",
    "بلدية المحلة (2022–2023) — صعد بيهم للدوري الممتاز",
    "المصري بالسلوم",
    "السكة الحديد"
   ],
   "leaving_risk": "none",
   "leaving_note": "",
   "sources": [
    "https://www.filgoal.com/articles/543888",
    "https://www.maspero.eg/sport/2026/12/11/1013269/",
    "https://3altrack.com/news/1787047127402",
    "https://3altrack.com/news/1787047127404",
    "https://www.vetogate.com/5789114"
   ]
  },
  {
   "club": "أبو قير للأسمدة",
   "coach": "هيثم شعبان",
   "nationality": "مصري",
   "since": "أكتوبر 2026",
   "style": "بيحب اللعب المباشر مع الاستحواذ — هو نفسه وصف فريقه كده في تصريحات له.",
   "career": [
    "أبو قير للأسمدة (أكتوبر 2026 – الآن)",
    "سيراميكا كليوباترا",
    "بتروجت والداخلية وطلائع الجيش وحرس الحدود"
   ],
   "leaving_risk": "none",
   "leaving_note": "",
   "sources": [
    "https://www.filgoal.com/articles/539380",
    "https://www.masrawy.com/sports/sports_news/details/2026/10/19/3065029/",
    "https://www.yallakora.com/egyptian-league/3031/news/569625/",
    "https://www.egyptscore.net/هيثم-شعبان-أبو-قير-للأسمدة/",
    "https://www.kooora.com/كرة-قدم/أخبار/1114843"
   ]
  },
  {
   "club": "بترول أسيوط",
   "coach": "رضا شحاتة",
   "nationality": "مصري",
   "since": "أكتوبر 2026",
   "style": "مفيش وصف تكتيكي واضح في التقارير؛ الإدارة بتقول إن الأداء كويس والتوفيق غايب.",
   "career": [
    "بترول أسيوط (أكتوبر 2026 – الآن)",
    "الجونة (سابقاً)"
   ],
   "leaving_risk": "none",
   "leaving_note": "",
   "sources": [
    "https://www.youm7.com/story/2026/10/29/7597739",
    "https://www.elbalad.news/7216771",
    "https://www.elmal3b.com/3342",
    "https://instakora.com/coaches/228/reda-shehata"
   ]
  },
  {
   "club": "الجونة",
   "coach": "علاء عبد العال",
   "nationality": "مصري",
   "since": "أكتوبر 2026",
   "style": "أشهر مدرب في مصر بـ3-5-2 «اركن الأتوبيس»: تكتل دفاعي ومرتدات، وأول واحد طبّق الطريقة دي في الدوري.",
   "career": [
    "الجونة (أكتوبر 2026 – الآن) — ولاية تالتة",
    "غزل المحلة (2025–2026)",
    "الجونة (2023–2025) — 126 ماتش",
    "الداخلية"
   ],
   "leaving_risk": "none",
   "leaving_note": "",
   "sources": [
    "https://elgounafootballclub.com/الجونة-يعلن-عودة-علاء-عبد-العال-مديرًا/",
    "https://www.youm7.com/story/2026/10/22/7590020",
    "https://www.alnaharegypt.com/1202695",
    "https://www.alwafd.news/6005076",
    "https://www.youm7.com/story/2026/12/12/7652135",
    "https://instakora.com/coaches/2434/alaa-abdel-aal"
   ]
  }
 ],
 "available": [
  {
   "name": "حسين عموتة",
   "nationality": "مغربي",
   "why_known": "درب الأهلي من يونيو لنوفمبر 2026. قبله كسب دوري أبطال أفريقيا 2017 مع الوداد كأول مدرب مغربي، وبطولة أمم أفريقيا للمحليين 2020 مع منتخب المغرب المحلي.",
   "last_club": "الأهلي (يونيو – نوفمبر 2026)",
   "sources": [
    "https://ar.wikipedia.org/wiki/الحسين_عموتة",
    "https://www.eremnews.com/sports/5vrjaaa",
    "https://www.masrawy.com/sports/sports_news/details/2026/11/29/3086465/"
   ]
  },
  {
   "name": "كرونسلاف يورتشيتش",
   "nationality": "كرواتي",
   "why_known": "قاد بيراميدز لكأس مصر وتاني الدوري، وقال في أكتوبر 2026 إنه بيفضل يرجع للشرق الأوسط ويشتغل في مشروع طويل المدى.",
   "last_club": "بيراميدز (فبراير 2024 – 2026)",
   "sources": [
    "https://www.vetogate.com/5229071",
    "https://www.youm7.com/story/2026/10/31/7601079"
   ]
  },
  {
   "name": "محمد الشيخ",
   "nationality": "مصري",
   "why_known": "عمل مع وادي دجلة 4 انتصارات متتالية أول مرة في تاريخ النادي ودخل المربع الذهبي في 2025-26، وبيقول إنه بيحلم بتدريب منتخب مصر.",
   "last_club": "وادي دجلة (حتى سبتمبر 2026)",
   "sources": [
    "https://www.masrawy.com/sports/sports_news/details/2025/9/20/2857529/",
    "https://www.elbalad.news/7187439",
    "https://www.youm7.com/story/2026/9/11/7542898"
   ]
  },
  {
   "name": "سيد عيد",
   "nationality": "مصري",
   "why_known": "قاد بتروجت في 12 ماتش الموسم ده (3 فوز و4 تعادل و5 خسارة) قبل ما يتشال في 10 ديسمبر 2026، وفريقه كان بيحارب في القاع.",
   "last_club": "منتخب السويس بتروجت (حتى ديسمبر 2026)",
   "sources": [
    "https://www.filgoal.com/articles/543870",
    "https://www.youm7.com/story/2026/12/10/7650939",
    "https://www.elbalad.news/7214501"
   ]
  },
  {
   "name": "مجدي عبد العاطي",
   "nationality": "مصري",
   "why_known": "درب أبو قير للأسمدة في أول موسم ليه في الممتاز واستقال في أكتوبر 2026، وكان من المرشحين لتدريب بتروجت قبل ما ياخدوها أحمد عبد الرؤوف.",
   "last_club": "أبو قير للأسمدة (حتى أكتوبر 2026)",
   "sources": [
    "https://www.masrawy.com/sports/sports_news/details/2026/10/19/3065029/",
    "https://www.yallakora.com/egyptian-league/3031/news/569625/",
    "https://www.youm7.com/story/2026/12/10/7650939"
   ]
  },
  {
   "name": "أحمد سامي",
   "nationality": "مصري",
   "why_known": "خد المصري البورسعيدي في سبتمبر 2026 خلفاً لعماد النحاس، واتنهت علاقته بيهم بالتراضي في نوفمبر 2026 بعد تراجع النتائج.",
   "last_club": "المصري البورسعيدي (سبتمبر – نوفمبر 2026)",
   "sources": [
    "https://www.almasryalyoum.com/news/details/4350718",
    "https://www.youm7.com/story/2026/11/1/7601281",
    "https://www.aljazeera.net/sport/2026/11/1/"
   ]
  },
  {
   "name": "أحمد مصطفى بيبو",
   "nationality": "مصري",
   "why_known": "بدأ الموسم مع الجونة واتشال في أكتوبر 2026 بعد 7 جولات من غير فوز (نقطتين والمركز الأخير)، وكان اسمه في مرشحي بترول أسيوط.",
   "last_club": "الجونة (حتى أكتوبر 2026)",
   "sources": [
    "https://www.youm7.com/story/2026/10/22/7590020",
    "https://www.elmal3b.com/3342",
    "https://www.365scores.com/ar/football/player/ahmed-mostafa-100737"
   ]
  },
  {
   "name": "أحمد خطاب",
   "nationality": "مصري",
   "why_known": "بدأ موسم 2026-27 مع غزل المحلة واتشال في سبتمبر 2026 بعد تراجع النتائج، وجاله خالد جلال بدله.",
   "last_club": "غزل المحلة (حتى سبتمبر 2026)",
   "sources": [
    "https://www.youm7.com/story/2026/9/11/7543289",
    "https://www.youm7.com/story/2026/12/11/7651200",
    "https://www.365scores.com/ar/football/player/ahmed-khattab-60470"
   ]
  },
  {
   "name": "أحمد عبد المقصود",
   "nationality": "مصري",
   "why_known": "درب بترول أسيوط واستقال في 21 أكتوبر 2026 بعد خسارة الزمالك، والفريق كان في المركز الـ16 ساعتها.",
   "last_club": "بترول أسيوط (حتى أكتوبر 2026)",
   "sources": [
    "https://www.masrawy.com/sports/sports_news/details/2026/10/21/3066489/",
    "https://www.youm7.com/story/2026/10/29/7597739",
    "https://www.youm7.com/story/2026/12/11/7651200"
   ]
  }
 ],
 "linked": [
  {
   "coach": "جوزيه جوميز",
   "club": "الأهلي",
   "note": "شائعات في 11 ديسمبر 2026 إن الأهلي عايزه، وهو قال إنه سمع كلام كتير بس مفيش عرض رسمي، والأهلي أغلق ملف المدرب الأجنبي في 12 ديسمبر 2026.",
   "sources": [
    "https://www.ysscores.com/ar/news/14120315/",
    "https://www.youm7.com/story/2026/12/12/7651142"
   ]
  },
  {
   "coach": "حمزة الجمل",
   "club": "الإسماعيلي",
   "note": "تقارير من 28 نوفمبر لـ3 ديسمبر 2026 إن الإسماعيلي عايزه، ورئيس الاتحاد قال مفيش عرض رسمي، والإسماعيلي عيّن أيمن الجمل في 12 ديسمبر 2026 فالقصة اتقفلت.",
   "sources": [
    "https://sisi.news/ar/news/1906-",
    "https://www.elbalad.news/7197166",
    "https://ismailyclub.org/news/"
   ]
  }
 ]
};

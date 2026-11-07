(() => {
  const CART_KEY = "maison-cart";
  const ADMIN_EMAIL = "admin@maisonaurelia.in";
  const CATEGORIES = ["Hair", "Color", "Skin", "Nails", "Spa", "Bridal"];
  const SLOT_CAP = 12;
  const TIME_SLOTS = Array.from({ length: 20 }, (_, i) => {
    const h = 10 + Math.floor(i / 2);
    const m = i % 2 === 0 ? "00" : "30";
    return `${String(h).padStart(2, "0")}:${m}`;
  });
  const BOOKING_STATUSES = ["pending", "confirmed", "completed", "cancelled"];
  const THEMES = [
    { id: "midnight", name: "Midnight Gold", kind: "dual", tagline: "Obsidian marble & liquid gold" },
    { id: "ivory", name: "Ivory Champagne", kind: "dual", tagline: "Sunlit silk & champagne leaf" },
    { id: "independence", name: "Independence Day", kind: "festival", tagline: "Saffron, white & India green" },
    { id: "republic", name: "Republic Day", kind: "festival", tagline: "Parade gold on tricolour silk" },
    { id: "holi", name: "Holi", kind: "festival", tagline: "A festival of colour & joy" },
    { id: "diwali", name: "Diwali", kind: "festival", tagline: "Diya glow, sparkle & gilt" },
    { id: "newyear", name: "New Year", kind: "festival", tagline: "Midnight countdown & confetti" },
    { id: "valentines", name: "Valentine's Day", kind: "festival", tagline: "Rose velvet & blush gold" },
    { id: "christmas", name: "Christmas", kind: "festival", tagline: "Evergreen, frost & candlelight" },
    { id: "womensday", name: "Women's Day", kind: "festival", tagline: "Orchid, pearl & celebration" },
  ];
  const THEME_VOICE = {
    midnight: {
      shortWish: "", muse: "House muse · midnight gold", pageTitle: "Maison Aurélia · Pali Hill",
      prefer: ["Hair", "Skin", "Bridal"],
      ribbon: (n, next) => next ? `${hourPhrase()}, ${n} — ${next.serviceName} is held for ${formatDate(next.date)}.` : n ? `${hourPhrase()}, ${n}. The maison is yours after dark.` : "Midnight gold on Pali Hill. Twelve chairs, never a crowd.",
      heroEyebrow: "Pali Hill · Bandra West · Mumbai",
      heroTitle: (n) => n ? `${hourPhrase()}, ${n}.` : "A quiet atelier for hair, skin and weddings.",
      heroLede: (n) => n ? "The lights are low, the gold is warm, and your chair is waiting when you are." : "Twelve chairs, three private suites, and a team that has dressed hair for the Taj, film stills, and Tuesday mornings when you simply want to look like yourself.",
      cta: "Request a slot", ctaGhost: "The atelier menu",
      menuOrnament: "The house menu", menuTitle: "What people actually book.",
      menuLede: "Prices in rupees, settled when you leave. GST extra as applicable.",
      floorTitle: "Who holds the chair.",
      bookTitle: "Choose a day, then send the desk a request.",
      bookNote: "Evening light on the garden court. Pick a day that feels like yours.",
      noticesTitle: "What people wrote after they left.",
      visitTitle: "14 Pali Hill, behind the jackfruit gate.",
      visitLede: "Ask the driver for the grey gate with the brass A. Valet takes the car; you walk the garden court.",
      accountLogin: "Welcome back.", accountRegister: "Open a profile.",
      profileOrnament: "Your book",
      footer: "A twelve-chair atelier behind a garden court. Hair, skin, nails and bridal — by appointment, never a crowd.",
      brandLine: "Pali Hill · Bandra West",
      toast: "The maison is in midnight gold.",
      botWish: (n) => n ? `${hourPhrase()}, ${n}.` : "Welcome to Maison Aurélia.",
      botLine: "The house is in midnight gold — quiet marble, a little gilt. I can read your book and hold a chair.",
      suggest: "The signature cut and the gold facial are what the floor keeps a standing hour for.",
    },
    ivory: {
      shortWish: "", muse: "House muse · ivory champagne", pageTitle: "Maison Aurélia · Ivory Champagne",
      prefer: ["Skin", "Nails", "Hair"],
      ribbon: (n, next) => next ? `${hourPhrase()}, ${n} — we are holding ${next.serviceName} on ${formatDate(next.date)}.` : n ? `${hourPhrase()}, ${n}. Sunlit silk, your name on the book.` : "Ivory champagne. The garden court is in daylight.",
      heroEyebrow: "Ivory champagne · Pali Hill",
      heroTitle: (n) => n ? `${hourPhrase()}, ${n}.` : "Sunlit silk and a quiet glass of champagne light.",
      heroLede: (n) => n ? "The rooms are pale gold this hour. Come as you are; we will send you out like yourself, only clearer." : "Daylight on silk, champagne leaf, and a floor that never hurries.",
      cta: "Hold a daylight hour", ctaGhost: "See the menu",
      menuOrnament: "Daylight menu", menuTitle: "Rituals for a sunlit chair.",
      menuLede: "Ivory hours favour skin, nails, and a precise cut.",
      floorTitle: "The artists in champagne light.",
      bookTitle: "A daylight chair, in your name.",
      bookNote: "Ivory is for mornings and late lunches. The court is quieter then.",
      noticesTitle: "Notices from the champagne rooms.",
      visitTitle: "The jackfruit gate, in daylight.",
      visitLede: "White stone, brass A, valet at the tree. Come in the morning if you can.",
      accountLogin: "Welcome back into the light.", accountRegister: "Open your maison profile.",
      profileOrnament: "Your daylight book",
      footer: "Ivory champagne on Pali Hill — by appointment, never a crowd.",
      brandLine: "Ivory · Pali Hill",
      toast: "The maison is in ivory champagne.",
      botWish: (n) => n ? `${hourPhrase()}, ${n}.` : "Welcome. The champagne rooms are open.",
      botLine: "Ivory today — sunlit silk, a slower chair. Tell me what you need.",
      suggest: "Pearl Hydra and the velvet manicure are the house’s daylight favourites.",
    },
    independence: {
      shortWish: "Jai Hind", muse: "House muse · Independence", pageTitle: "Maison Aurélia · Jai Hind",
      prefer: ["Color", "Hair", "Bridal"],
      ribbon: (n, next) => next ? `Jai Hind${n ? `, ${n}` : ""} — ${next.serviceName} is on the book for ${formatDate(next.date)}.` : n ? `Jai Hind, ${n}. Saffron, white and India green on Pali Hill.` : "Jai Hind. The maison wears the tricolour today.",
      heroEyebrow: "Independence Day · Pali Hill",
      heroTitle: (n) => n ? `Jai Hind, ${n}.` : "Jai Hind from Maison Aurélia.",
      heroLede: () => "Saffron, white and India green on the court. Wear the day in your hair — we will cut it so it photographs in the parade light.",
      cta: "Reserve a tricolour hour", ctaGhost: "The festive menu",
      menuOrnament: "Independence menu", menuTitle: "Hair for the fifteenth.",
      menuLede: "Colour and cut, so the day sits well in photographs.",
      floorTitle: "The floor, in tricolour.",
      bookTitle: "Hold a chair for Independence Day.",
      bookNote: "The fifteenth books early. If you want colour, say so in the notes.",
      noticesTitle: "Guest book for the fifteenth.",
      visitTitle: "Pali Hill, dressed for the flag.",
      visitLede: "Tricolour at the gate. Valet as usual; the court is in saffron and green.",
      accountLogin: "Jai Hind — welcome back.", accountRegister: "Join the maison this Independence.",
      profileOrnament: "Your Independence book",
      footer: "Jai Hind from a twelve-chair atelier on Pali Hill.",
      brandLine: "Jai Hind · Pali Hill",
      toast: "Jai Hind — the maison is in tricolour.",
      botWish: (n) => `Jai Hind${n ? `, ${n}` : ""}.`,
      botLine: "Independence Day on the floor. Saffron, white, India green — and a chair if you want to look like the day.",
      suggest: "Lumière Balayage and the atelier cut are what people book before the flag is raised.",
    },
    republic: {
      shortWish: "Happy Republic Day", muse: "House muse · Republic", pageTitle: "Maison Aurélia · Republic Day",
      prefer: ["Hair", "Bridal", "Color"],
      ribbon: (n, next) => next ? `Happy Republic Day${n ? `, ${n}` : ""} — ${next.serviceName}, ${formatDate(next.date)}.` : n ? `Happy Republic Day, ${n}. Parade gold on the court.` : "Happy Republic Day. Parade gold on tricolour silk.",
      heroEyebrow: "Republic Day · 26 January",
      heroTitle: (n) => n ? `Happy Republic Day, ${n}.` : "Happy Republic Day from the maison.",
      heroLede: () => "Parade gold, a precise part, and a court that knows the anthem. Come in for the twenty-sixth.",
      cta: "Hold a Republic hour", ctaGhost: "Atelier menu",
      menuOrnament: "Republic menu", menuTitle: "Dressed for the twenty-sixth.",
      menuLede: "Cuts, colour and bridal hours for the parade and the party after.",
      floorTitle: "Artists for Republic Day.",
      bookTitle: "A chair for the twenty-sixth.",
      bookNote: "Republic mornings go first. Leave a note if you are going on to a gathering.",
      noticesTitle: "Notices from Republic week.",
      visitTitle: "The gate, in parade gold.",
      visitLede: "Tricolour silk, gold at the brass A. Valet will take the car.",
      accountLogin: "Happy Republic Day — come in.", accountRegister: "Open a profile for the twenty-sixth.",
      profileOrnament: "Your Republic book",
      footer: "Happy Republic Day from Pali Hill.",
      brandLine: "Republic · Pali Hill",
      toast: "Happy Republic Day — parade gold is on.",
      botWish: (n) => `Happy Republic Day${n ? `, ${n}` : ""}.`,
      botLine: "The twenty-sixth is on the floor. I can hold a chair before the parade, or after.",
      suggest: "The atelier cut and soirée makeup are the Republic week rituals.",
    },
    holi: {
      shortWish: "Happy Holi", muse: "House muse · Holi", pageTitle: "Maison Aurélia · Happy Holi",
      prefer: ["Color", "Hair", "Skin"],
      ribbon: (n, next) => next ? `Happy Holi${n ? `, ${n}` : ""} — ${next.serviceName} is waiting on ${formatDate(next.date)}.` : n ? `Happy Holi, ${n}. Come in colour; leave in a colour we mixed for you.` : "Happy Holi. The maison is a festival of colour today.",
      heroEyebrow: "Holi · Pali Hill",
      heroTitle: (n) => n ? `Happy Holi, ${n}.` : "Happy Holi from Maison Aurélia.",
      heroLede: () => "Gulal in the garden, then a proper tone in the colour suite. Play; we will put your hair back together.",
      cta: "Book a Holi chair", ctaGhost: "Colour & repair",
      menuOrnament: "Holi menu", menuTitle: "Colour, then calm.",
      menuLede: "Balayage, keratin and a gold facial after the colour has had its fun.",
      floorTitle: "Who will mix your tone.",
      bookTitle: "Hold a Holi hour — before or after the colour.",
      bookNote: "Before Holi: a protective ritual. After: a tone and a hydra. Tell the desk which.",
      noticesTitle: "Coloured-in notices.",
      visitTitle: "The court, in gulal light.",
      visitLede: "Expect colour on the path. Valet still takes the car; we still take our time.",
      accountLogin: "Happy Holi — welcome back.", accountRegister: "Open a profile in colour.",
      profileOrnament: "Your Holi book",
      footer: "Happy Holi from the garden court.",
      brandLine: "Happy Holi · Pali Hill",
      toast: "Happy Holi — the maison is in colour.",
      botWish: (n) => `Happy Holi${n ? `, ${n}` : ""}.`,
      botLine: "Rang barse on Pali Hill. I can hold colour before the festival, or a repair after.",
      suggest: "Lumière Balayage before; Caviar Keratin and Pearl Hydra after. Which side of Holi are you on?",
    },
    diwali: {
      shortWish: "Shubh Diwali", muse: "House muse · Diwali", pageTitle: "Maison Aurélia · Shubh Diwali",
      prefer: ["Bridal", "Skin", "Color"],
      ribbon: (n, next) => next ? `Shubh Diwali${n ? `, ${n}` : ""} — ${next.serviceName} is lit for ${formatDate(next.date)}.` : n ? `Shubh Diwali, ${n}. The diyas are lit on Pali Hill, and so is your chair.` : "Shubh Diwali from Maison Aurélia. The diyas are lit on Pali Hill.",
      heroEyebrow: "Shubh Deepavali · Pali Hill",
      heroTitle: (n) => n ? `Shubh Diwali, ${n}.` : "Shubh Diwali from the maison.",
      heroLede: () => "Gold leaf, warm oil, and a chair reserved before the parties begin. Come glowing; leave luminous.",
      cta: "Hold a Diwali hour", ctaGhost: "Gold, bridal, glow",
      menuOrnament: "Diwali menu", menuTitle: "Light, gold, and the week of parties.",
      menuLede: "24K Gold Facial, bridal hours, and colour mixed for diya light and camera flash.",
      floorTitle: "Who dresses you for the lights.",
      bookTitle: "A chair in diya light, in your name.",
      bookNote: "Diwali week is the busiest book of the year. Take the day while it is still yours.",
      noticesTitle: "Notices written after the lights.",
      visitTitle: "The garden court, in diyas.",
      visitLede: "Diyas along the path to the brass A. Valet at the jackfruit tree; you walk in gold.",
      accountLogin: "Shubh Diwali — come in.", accountRegister: "Open a profile for the lights.",
      profileOrnament: "Your Diwali book",
      footer: "Shubh Diwali from a twelve-chair atelier behind a garden court of diyas.",
      brandLine: "Shubh Diwali · Pali Hill",
      toast: "Shubh Diwali — the diyas are lit.",
      botWish: (n) => `Shubh Diwali${n ? `, ${n}` : ""}.`,
      botLine: "The floor smells of diya and tuberose. I can read your book, hold gold or bridal, and walk you through the week of parties.",
      suggest: "Most of Bandra takes the 24K Gold Facial or Bridal Maison Day before Lakshmi Puja. Shall I lay one in your cart?",
    },
    newyear: {
      shortWish: "Happy New Year", muse: "House muse · New Year", pageTitle: "Maison Aurélia · Happy New Year",
      prefer: ["Hair", "Skin", "Bridal"],
      ribbon: (n, next) => next ? `Happy New Year${n ? `, ${n}` : ""} — first up, ${next.serviceName} on ${formatDate(next.date)}.` : n ? `Happy New Year, ${n}. First chair of the year, if you want it.` : "Happy New Year. Confetti on midnight gold.",
      heroEyebrow: "New Year · Pali Hill",
      heroTitle: (n) => n ? `Happy New Year, ${n}.` : "Happy New Year from Maison Aurélia.",
      heroLede: () => "Countdown light, a clean cut, and a face that can walk into January. The first chair is the quietest.",
      cta: "Take the first chair", ctaGhost: "New year menu",
      menuOrnament: "New year menu", menuTitle: "Start the year looking like yourself.",
      menuLede: "Cuts, gold, hydra — the reset before the invitations begin again.",
      floorTitle: "The floor at midnight.",
      bookTitle: "The first hour of the year, in your name.",
      bookNote: "New Year’s Eve bridal is Monday-rules: closed floor. Weekdays after are the reset.",
      noticesTitle: "What people wrote in the new year.",
      visitTitle: "Pali Hill, after midnight.",
      visitLede: "Confetti on the court, then the usual valet and the brass A.",
      accountLogin: "Happy New Year — welcome back.", accountRegister: "Begin the year on the book.",
      profileOrnament: "Your new-year book",
      footer: "Happy New Year from Pali Hill.",
      brandLine: "New Year · Pali Hill",
      toast: "Happy New Year — confetti on the court.",
      botWish: (n) => `Happy New Year${n ? `, ${n}` : ""}.`,
      botLine: "Midnight is dressed. I can hold the first chair of the year, or the last of the old one.",
      suggest: "Signature cut and Pearl Hydra are how most guests step into January.",
    },
    valentines: {
      shortWish: "Happy Valentine's", muse: "House muse · Valentine's", pageTitle: "Maison Aurélia · Valentine's Day",
      prefer: ["Skin", "Nails", "Bridal"],
      ribbon: (n, next) => next ? `Happy Valentine's${n ? `, ${n}` : ""} — ${next.serviceName} on ${formatDate(next.date)}.` : n ? `Happy Valentine's, ${n}. For you, or the two of you.` : "Happy Valentine's. Rose velvet and blush gold.",
      heroEyebrow: "Valentine's Day · Pali Hill",
      heroTitle: (n) => n ? `Happy Valentine's, ${n}.` : "Happy Valentine's from the maison.",
      heroLede: () => "Rose velvet, a blush manicure, and a chair that is only yours. Come alone or together — the suite can close.",
      cta: "Hold a Valentine hour", ctaGhost: "Skin, nails, glow",
      menuOrnament: "Valentine menu", menuTitle: "For the fourteenth, and the dinner after.",
      menuLede: "Gold facial, couture nails, soirée makeup. Soft, not costume.",
      floorTitle: "Who will dress the day.",
      bookTitle: "A closed suite, if you want it.",
      bookNote: "Say in the notes if this is for two. We can hold adjoining chairs.",
      noticesTitle: "Soft notices.",
      visitTitle: "The court, in rose.",
      visitLede: "Blush gold at the gate. Valet, then the garden, then a quiet room.",
      accountLogin: "Happy Valentine's — come in.", accountRegister: "Open a profile for the fourteenth.",
      profileOrnament: "Your Valentine book",
      footer: "Happy Valentine's from a private atelier on Pali Hill.",
      brandLine: "Valentine's · Pali Hill",
      toast: "Happy Valentine's — rose velvet is on.",
      botWish: (n) => `Happy Valentine's${n ? `, ${n}` : ""}.`,
      botLine: "The fourteenth is in rose. I can hold one chair or two, and keep the suite quiet.",
      suggest: "24K Gold Facial, Velvet Couture Manicure, Soirée Makeup — that is the house Valentine cart.",
    },
    christmas: {
      shortWish: "Merry Christmas", muse: "House muse · Christmas", pageTitle: "Maison Aurélia · Merry Christmas",
      prefer: ["Hair", "Skin", "Bridal"],
      ribbon: (n, next) => next ? `Merry Christmas${n ? `, ${n}` : ""} — ${next.serviceName} on ${formatDate(next.date)}.` : n ? `Merry Christmas, ${n}. Evergreen, frost and your name on the book.` : "Merry Christmas. Evergreen, frost and candlelight on the court.",
      heroEyebrow: "Christmas · Pali Hill",
      heroTitle: (n) => n ? `Merry Christmas, ${n}.` : "Merry Christmas from Maison Aurélia.",
      heroLede: () => "Candlelight in the garden, a silk-press finish, and a chair before the lunches begin.",
      cta: "Hold a Christmas hour", ctaGhost: "The winter menu",
      menuOrnament: "Christmas menu", menuTitle: "Candlelight, not costume.",
      menuLede: "Cuts, gold, bridal hours for the lunches and the midnight mass after.",
      floorTitle: "The floor, in frost and gilt.",
      bookTitle: "A winter chair in your name.",
      bookNote: "Christmas week fills from the twenty-third. Notes help if you are going on to a lunch.",
      noticesTitle: "Winter notices.",
      visitTitle: "The jackfruit gate, in evergreen.",
      visitLede: "Candlelight along the path. Valet as always; come in from the cold.",
      accountLogin: "Merry Christmas — welcome back.", accountRegister: "Open a profile for Christmas week.",
      profileOrnament: "Your Christmas book",
      footer: "Merry Christmas from Pali Hill.",
      brandLine: "Christmas · Pali Hill",
      toast: "Merry Christmas — candlelight is on.",
      botWish: (n) => `Merry Christmas${n ? `, ${n}` : ""}.`,
      botLine: "Evergreen on the court. I can hold a chair before the lunches, or a quiet hour on Boxing Day.",
      suggest: "Atelier cut and 24K Gold Facial are the Christmas-week rituals.",
    },
    womensday: {
      shortWish: "Happy Women's Day", muse: "House muse · Women's Day", pageTitle: "Maison Aurélia · Women's Day",
      prefer: ["Skin", "Hair", "Nails"],
      ribbon: (n, next) => next ? `Happy Women's Day${n ? `, ${n}` : ""} — ${next.serviceName} is yours on ${formatDate(next.date)}.` : n ? `Happy Women's Day, ${n}. The floor is yours.` : "Happy Women's Day. Orchid, pearl, and the chair in your name.",
      heroEyebrow: "International Women's Day · Pali Hill",
      heroTitle: (n) => n ? `Happy Women's Day, ${n}.` : "Happy Women's Day from the maison.",
      heroLede: () => "Orchid and pearl, a chair that does not hurry, and a team that has always worked for women first.",
      cta: "Take your chair", ctaGhost: "The house menu",
      menuOrnament: "Women's Day menu", menuTitle: "For you. Not for an occasion, unless you want one.",
      menuLede: "Skin, cut, nails — whatever makes the eighth of March feel like your own.",
      floorTitle: "Women who hold the chair.",
      bookTitle: "An hour that is only yours.",
      bookNote: "If this is a gift, put their name in the notes. The desk will treat it as a closed hour.",
      noticesTitle: "Notices from the eighth.",
      visitTitle: "Pali Hill, in orchid and pearl.",
      visitLede: "The gate is yours. Valet, garden, a room that can close.",
      accountLogin: "Happy Women's Day — come in.", accountRegister: "A profile in your name.",
      profileOrnament: "Your book",
      footer: "Happy Women's Day from Maison Aurélia, Pali Hill.",
      brandLine: "Women's Day · Pali Hill",
      toast: "Happy Women's Day — the floor is yours.",
      botWish: (n) => `Happy Women's Day${n ? `, ${n}` : ""}.`,
      botLine: "The eighth is for you. I can hold a chair, say nothing of anyone else, and keep the suite quiet.",
      suggest: "Pearl Hydra, the atelier cut, the velvet manicure — pick what feels like a gift to yourself.",
    },
  };
  const ARTISTS = [
    { name: "Anjali Menon", role: "Colour director", bio: "Balayage and bridal colour. Fourteen years, including a season at London’s Daniel Galvin.", image: "./images/artist-anjali.jpg" },
    { name: "Rohan Dias", role: "Cut & gentlemen", bio: "Atelier cuts and the hot-towel chair. Previously at BBlunt Colaba.", image: "./images/artist-rohan.jpg" },
    { name: "Meher Khan", role: "Skin & spa", bio: "Gold facial, hydra and shirodhara. Trained in Coimbatore and Paris.", image: "./images/artist-meher.jpg" },
  ];
  const CATEGORY_IMAGES = {
    Hair: "./images/cut.jpg",
    Color: "./images/balayage.jpg",
    Skin: "./images/facial.jpg",
    Nails: "./images/nails.jpg",
    Spa: "./images/spa.jpg",
    Bridal: "./images/bridal.jpg",
  };
  const SERVICE_IMAGES = {
    "11111111-1111-1111-1111-111111111101": "./images/cut.jpg",
    "11111111-1111-1111-1111-111111111102": "./images/balayage.jpg",
    "11111111-1111-1111-1111-111111111103": "./images/keratin.jpg",
    "11111111-1111-1111-1111-111111111104": "./images/facial.jpg",
    "11111111-1111-1111-1111-111111111105": "./images/hydra.jpg",
    "11111111-1111-1111-1111-111111111106": "./images/nails.jpg",
    "11111111-1111-1111-1111-111111111107": "./images/spa.jpg",
    "11111111-1111-1111-1111-111111111108": "./images/bridal.jpg",
    "11111111-1111-1111-1111-111111111109": "./images/barber.jpg",
    "11111111-1111-1111-1111-111111111110": "./images/makeup.jpg",
  };
  const FALLBACK_IMAGE = "./images/cut.jpg";

  const ui = {
    menuOpen: false,
    adminTab: "home",
    serviceFilter: "All",
    formMsg: null,
    editingId: null,
    reviewRating: 5,
    loginError: "",
    accountMode: "login",
    reviewBookingId: "",
    checkoutOffer: "",
    cancelId: "",
    loading: false,
    chatOpen: false,
    chatTyping: false,
    lastChatTheme: "",
    chatSaid: {},
  };

  const chatLog = [];

  const cache = {
    services: [],
    orders: [],
    bookings: [],
    reviews: [],
    slots: [],
    occupancy: {},
    themeId: "midnight",
    profile: null,
  };

  let sb = null;

  function configured() {
    const cfg = window.MAISON_CONFIG || {};
    return Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey);
  }

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  function inr(value) {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Math.round(value || 0));
  }

  function formatDate(isoDate) {
    const date = new Date(`${isoDate}T12:00:00`);
    if (Number.isNaN(date.getTime())) return isoDate;
    return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  }

  function todayIso() {
    const d = new Date();
    return toIsoDate(d);
  }

  function toIsoDate(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function addDaysIso(iso, n) {
    const d = new Date(`${iso}T12:00:00`);
    d.setDate(d.getDate() + n);
    return toIsoDate(d);
  }

  function upcomingDays(count = 14) {
    const start = todayIso();
    return Array.from({ length: count }, (_, i) => addDaysIso(start, i));
  }

  function isAdmin() {
    return cache.profile?.role === "admin";
  }

  function currentUser() {
    return cache.profile;
  }

  function firstName(user = currentUser()) {
    const name = String(user?.name || "").trim();
    return name.split(/\s+/)[0] || "";
  }

  function hourPhrase() {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  }

  function voice() {
    return THEME_VOICE[cache.themeId] || THEME_VOICE.midnight;
  }

  function nextUpcoming() {
    const user = currentUser();
    if (!user) return null;
    return cache.bookings
      .filter((b) => b.userId === user.id && isUpcoming(b))
      .sort((a, b) => bookingMoment(a) - bookingMoment(b))[0] || null;
  }

  function themedFeatured() {
    const prefer = voice().prefer || [];
    const ranked = [...cache.services].sort((a, b) => {
      const pa = prefer.indexOf(a.category);
      const pb = prefer.indexOf(b.category);
      const sa = pa === -1 ? 99 : pa;
      const sb = pb === -1 ? 99 : pb;
      if (sa !== sb) return sa - sb;
      return Number(b.featured) - Number(a.featured);
    });
    const featured = cache.services.filter((s) => s.featured);
    const pick = ranked.filter((s) => s.featured).concat(ranked.filter((s) => !s.featured));
    return (prefer.length ? pick : featured).slice(0, 3);
  }

  function toast(text, kind = "ok") {
    const stack = document.getElementById("toasts");
    if (!stack) return;
    const el = document.createElement("div");
    el.className = `toast-pop ${kind}`;
    el.innerHTML = `<p>${esc(text)}</p><button type="button" aria-label="Dismiss">×</button>`;
    el.querySelector("button").addEventListener("click", () => dismissToast(el));
    stack.appendChild(el);
    setTimeout(() => dismissToast(el), 5200);
  }

  function dismissToast(el) {
    if (!el || el.classList.contains("out")) return;
    el.classList.add("out");
    setTimeout(() => el.remove(), 280);
  }

  function errMsg(error, fallback) {
    return error?.message || fallback || "Something went wrong.";
  }

  function resolveImage(row) {
    if (SERVICE_IMAGES[row.id]) return SERVICE_IMAGES[row.id];
    const img = String(row.image || "").trim();
    if (img.startsWith("./images/") || img.startsWith("images/")) return img.startsWith("./") ? img : `./${img}`;
    if (img && !/unsplash\.com|picsum\.photos|via\.placeholder|placehold\.co/i.test(img)) return img;
    return CATEGORY_IMAGES[row.category] || FALLBACK_IMAGE;
  }

  function mapService(row) {
    return {
      id: row.id,
      name: row.name,
      category: row.category,
      description: row.description,
      price: row.price,
      image: resolveImage(row),
      featured: row.featured,
    };
  }

  function media(src, alt) {
    return `<div class="card-media"><img src="${esc(src)}" alt="${esc(alt)}" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'" /></div>`;
  }

  function reviewCount(serviceId) {
    return serviceId ? cache.reviews.filter((r) => r.serviceId === serviceId).length : cache.reviews.length;
  }

  function starSvg(kind, gid) {
    const fill = kind === "empty" ? "none" : "currentColor";
    const half = kind === "half"
      ? `<defs><linearGradient id="${gid}"><stop offset="50%" stop-color="currentColor"/><stop offset="50%" stop-color="currentColor" stop-opacity="0.22"/></linearGradient></defs>`
      : "";
    const paint = kind === "half" ? `url(#${gid})` : fill;
    return `<svg class="star-ico ${kind}" viewBox="0 0 24 24" aria-hidden="true">${half}<path fill="${paint}" stroke="currentColor" stroke-width="1.4" d="M12 3.2l2.47 5.01 5.53.8-4 3.9.94 5.5L12 16.9 7.06 18.41l.94-5.5-4-3.9 5.53-.8L12 3.2z"/></svg>`;
  }

  function starRow(avg, count) {
    if (!count) return `<span class="star-row" aria-label="No reviews yet"><span class="star-meta">New</span></span>`;
    const full = Math.min(5, Math.floor(avg));
    const frac = avg - full;
    const half = frac >= 0.25 && full < 5;
    const gid = `hs-${Math.round(avg * 100)}-${count}-${full}`;
    let icons = "";
    for (let i = 1; i <= 5; i += 1) {
      if (i <= full) icons += starSvg("full");
      else if (i === full + 1 && half) icons += starSvg("half", `${gid}-${i}`);
      else icons += starSvg("empty");
    }
    return `<span class="star-row" aria-label="${avg.toFixed(1)} out of 5 from ${count} ${count === 1 ? "rating" : "ratings"}">${icons}<span class="star-meta">${avg.toFixed(1)} (${count})</span></span>`;
  }

  function starsFixed(n) {
    return `<span class="star-row">${[1, 2, 3, 4, 5].map((i) => starSvg(i <= n ? "full" : "empty")).join("")}</span>`;
  }

  function mapOrder(row) {
    return {
      id: row.id,
      userId: row.user_id,
      guestName: row.guest_name,
      email: row.email,
      phone: row.phone,
      notes: row.notes,
      catalogTotal: row.catalog_total,
      offeredTotal: row.offered_total,
      bargainStatus: row.bargain_status,
      status: row.status,
      createdAt: row.created_at,
    };
  }

  function mapBooking(row) {
    return {
      id: row.id,
      orderId: row.order_id,
      userId: row.user_id,
      serviceId: row.service_id,
      serviceName: row.service_name,
      date: row.date,
      time: row.time,
      listedPrice: row.listed_price,
      status: row.status,
    };
  }

  function mapReview(row) {
    return {
      id: row.id,
      userId: row.user_id || "",
      bookingId: row.booking_id || "",
      serviceId: row.service_id,
      serviceName: row.service_name,
      guestName: row.guest_name,
      rating: row.rating,
      comment: row.comment,
      createdAt: row.created_at,
    };
  }

  function cartKey() {
    return `${CART_KEY}:${cache.profile?.id || "guest"}`;
  }

  function cartFor() {
    try {
      const raw = JSON.parse(localStorage.getItem(cartKey()) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  function saveCart(items) {
    localStorage.setItem(cartKey(), JSON.stringify(items));
  }

  function seenBargainKey() {
    return `maison-seen-bargains:${currentUser()?.id || ""}`;
  }

  function seenBargainIds() {
    try {
      const raw = JSON.parse(localStorage.getItem(seenBargainKey()) || "[]");
      return new Set(Array.isArray(raw) ? raw : []);
    } catch {
      return new Set();
    }
  }

  function markAcceptedBargainsSeen() {
    const user = currentUser();
    if (!user) return;
    const seen = seenBargainIds();
    cache.orders.forEach((o) => {
      if (o.userId === user.id && o.bargainStatus === "accepted") seen.add(o.id);
    });
    localStorage.setItem(seenBargainKey(), JSON.stringify([...seen]));
  }

  function profileAlerts() {
    const user = currentUser();
    if (!user) return 0;
    const seen = seenBargainIds();
    return cache.orders.filter((o) => {
      if (o.userId !== user.id) return false;
      if (o.bargainStatus === "rejected" && o.status === "pending") return true;
      if (o.bargainStatus === "accepted" && !seen.has(o.id)) return true;
      return false;
    }).length;
  }

  function deskAlerts() {
    if (!isAdmin()) return 0;
    return cache.orders.filter((o) => o.status === "pending" && o.bargainStatus !== "rejected").length;
  }

  function navBadge(n, title) {
    if (!n) return "";
    const label = n > 99 ? "99+" : String(n);
    return `<span class="cart-count ping" title="${esc(title || "")}">${label}</span>`;
  }

  function orderOf(booking) {
    return cache.orders.find((o) => o.id === booking.orderId);
  }

  function loadTone(n) {
    if (n <= 0) return "green";
    if (n >= SLOT_CAP) return "red";
    if (n >= 10) return "orange";
    if (n >= 7) return "yellow";
    return "mint";
  }

  function slotKey(time) {
    const m = String(time || "").trim().match(/^(\d{1,2}):(\d{2})/);
    if (!m) return "";
    return `${m[1].padStart(2, "0")}:${m[2]}`;
  }

  function formatClock(time) {
    const [h, m] = String(time || "").split(":").map(Number);
    if (!Number.isFinite(h)) return time || "";
    const hr = h % 12 || 12;
    return `${hr}:${String(Number.isFinite(m) ? m : 0).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  }

  function hourLoad(date, time, skipIdx = -1) {
    if (!date || !time) return 0;
    const key = slotKey(time);
    if (!key) return 0;
    const map = cache.occupancy[date] && typeof cache.occupancy[date] === "object" ? cache.occupancy[date] : {};
    const db = Number(map[key] || 0);
    const extra = cartFor().filter((item, i) => i !== skipIdx && item.date === date && slotKey(item.time) === key).length;
    return db + extra;
  }

  function hourPassed(date, time) {
    if (!date || !time || date < todayIso()) return true;
    if (date > todayIso()) return false;
    const now = new Date();
    const [h, m] = time.split(":").map(Number);
    return now.getHours() > h || (now.getHours() === h && now.getMinutes() >= m);
  }

  function slotLocked(date, time, skipIdx = -1) {
    if (!date || !time) return true;
    if (hourPassed(date, time)) return true;
    return hourLoad(date, time, skipIdx) >= SLOT_CAP;
  }

  function seatsLeft(date, time, skipIdx = -1) {
    return Math.max(0, SLOT_CAP - hourLoad(date, time, skipIdx));
  }

  function rushCopy(left) {
    if (left === 1) return "Last chair this slot. Take it before it goes.";
    if (left === 2) return "Only two chairs left this slot — the floor is filling. Hold it while it is still yours.";
    return "";
  }

  async function ensureOccupancy(date, force = false) {
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !sb) return;
    if (!force && cache.occupancy[date] != null) return;
    const { data, error } = await sb.rpc("list_hour_occupancy", { p_date: date });
    const map = {};
    let fromRpc = false;
    if (!error) {
      (Array.isArray(data) ? data : []).forEach((row) => {
        const key = slotKey(row.slot_time || row.time || row.slot_hour);
        const taken = Number(row.taken);
        if (key && Number.isFinite(taken)) {
          map[key] = taken;
          fromRpc = true;
        }
      });
    }
    if (!fromRpc) {
      cache.bookings.forEach((b) => {
        if (String(b.date || "").slice(0, 10) !== date || b.status === "cancelled") return;
        const key = slotKey(b.time);
        if (key) map[key] = (map[key] || 0) + 1;
      });
    }
    cache.occupancy[date] = map;
  }

  function averageRating(serviceId) {
    const list = serviceId ? cache.reviews.filter((r) => r.serviceId === serviceId) : cache.reviews;
    if (!list.length) return 0;
    return list.reduce((sum, r) => sum + r.rating, 0) / list.length;
  }

  function hasReviewedService(userId, serviceId) {
    return cache.reviews.some((r) => r.userId === userId && r.serviceId === serviceId);
  }

  function maxBargainPercent(total) {
    if (total < 10000) return 0;
    if (total >= 50000) return 10;
    if (total >= 40000) return 8;
    if (total >= 30000) return 7;
    if (total >= 20000) return 6;
    return 5;
  }

  function minOffer(total) {
    const pct = maxBargainPercent(total);
    return pct ? Math.ceil(total * (1 - pct / 100)) : total;
  }

  const STATUS_LABELS = { pending: "Pending", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled" };

  function statusSeal(status, bargainStatus) {
    let key = ["pending", "confirmed", "completed", "cancelled"].includes(status) ? status : "pending";
    if (key !== "cancelled") {
      if (bargainStatus === "pending") key = "bargain";
      else if (bargainStatus === "rejected" && status === "pending") key = "bargain";
    }
    const labels = { ...STATUS_LABELS, bargain: bargainStatus === "rejected" ? "Price" : "Bargain" };
    return `<div class="status-seal status-seal-${key}" title="${labels[key]}">
      <img src="./badges/${key}.svg?v=2" alt="" width="52" height="52" />
      <span>${labels[key]}</span>
    </div>`;
  }

  function bargainDeskNote(order) {
    const offer = inr(order.offeredTotal);
    const atelier = inr(order.catalogTotal);
    if (order.bargainStatus === "pending") {
      return `Bargain awaiting the desk (${maxBargainPercent(order.catalogTotal)}% ceiling). Guest offered ${offer} on ${atelier}.`;
    }
    if (order.bargainStatus === "accepted") {
      if (order.status === "cancelled") return `Bargain of ${offer} was accepted, then the reservation was cancelled.`;
      return `Bargain accepted at ${offer}.`;
    }
    if (order.bargainStatus === "rejected") {
      if (order.status === "cancelled") {
        return `The guest released the slot after the desk declined their offer of ${offer}. They did not take the atelier price of ${atelier}.`;
      }
      return `Bargain declined (guest offered ${offer}). Waiting for them to agree to ${atelier} or release the slot.`;
    }
    return "";
  }

  function statusButtons(order) {
    if (guestReleasedBargain(order)) {
      return `<p class="lede">Status is locked on Cancelled. The guest released the slot after declining the atelier price.</p>`;
    }
    return `<div class="status-picks" role="group" aria-label="Reservation status">
      ${BOOKING_STATUSES.map((st) => `<button type="button" class="status-btn ${st} ${order.status === st ? "on" : ""}" data-action="set-status" data-id="${esc(order.id)}" data-status="${st}">${STATUS_LABELS[st]}</button>`).join("")}
    </div>`;
  }

  function getRoute() {
    const raw = location.hash.replace(/^#/, "") || "/";
    const [pathPart, qs] = raw.split("?");
    return { path: pathPart || "/", params: new URLSearchParams(qs || "") };
  }

  function navigate(to) {
    location.hash = to.startsWith("#") ? to.slice(1) : to;
  }

  function paintFx() {
    const layer = document.getElementById("fx");
    if (!layer) return;
    const id = cache.themeId;
    if (id === "midnight" || id === "ivory") {
      layer.innerHTML = "";
      return;
    }
    const colors = ["#ff5a3c", "#ffd65a", "#45e0ff", "#ff6ad5", "#7cff6b", "#ffffff"];
    let html = "";
    for (let i = 0; i < 36; i += 1) {
      const left = `${(i * 37 + 11) % 100}%`;
      const delay = `${(i * 0.37) % 6}s`;
      const duration = `${6 + (i % 5)}s`;
      const size = `${6 + (i % 12)}px`;
      const common = `left:${left};animation-delay:${delay};animation-duration:${duration};width:${size};height:${size};`;
      if (id === "diwali") html += `<span class="sparkle" style="${common}top:${(i * 17) % 90}%"></span>`;
      else if (id === "newyear") html += `<span class="confetti" style="${common}background:${i % 2 ? "#e8d27a" : "#7aa2ff"};top:-${(i * 9) % 30}vh"></span>`;
      else if (id === "holi") html += `<span class="holi-dot" style="${common}background:${colors[i % colors.length]};opacity:.55;filter:blur(1px);top:-${(i * 8) % 20}vh"></span>`;
      else if (id === "christmas") html += `<span class="snow" style="${common}background:#fff;opacity:.7;top:-${(i * 7) % 25}vh"></span>`;
      else if (id === "valentines" || id === "womensday") html += `<span class="heart" style="${common}background:${id === "womensday" ? "#c97bc9" : "#e05a7a"};border-radius:12px 12px 4px 12px;opacity:.45;top:-${(i * 6) % 22}vh"></span>`;
      else html += `<span class="sparkle" style="${common}background:${i % 2 ? "#ff9933" : "#138808"};top:${(i * 13) % 80}%"></span>`;
    }
    layer.innerHTML = html;
  }

  async function refreshPublic() {
    if (!sb) return;
    const [services, reviews, settings] = await Promise.all([
      sb.from("services").select("*").order("created_at", { ascending: true }),
      sb.from("reviews").select("*").order("created_at", { ascending: false }),
      sb.from("site_settings").select("*").eq("id", 1).maybeSingle(),
    ]);
    if (services.data) cache.services = services.data.map(mapService);
    if (reviews.data) cache.reviews = reviews.data.map(mapReview);
    if (settings.data?.theme_id) cache.themeId = settings.data.theme_id;
    cache.occupancy = {};
    document.documentElement.setAttribute("data-theme", cache.themeId);
  }

  async function refreshPrivate() {
    if (!sb || !cache.profile) {
      cache.orders = [];
      cache.bookings = [];
      return;
    }
    const [orders, bookings] = await Promise.all([
      sb.from("orders").select("*").order("created_at", { ascending: false }),
      sb.from("bookings").select("*"),
    ]);
    if (orders.data) cache.orders = orders.data.map(mapOrder);
    if (bookings.data) cache.bookings = bookings.data.map(mapBooking);
  }

  async function flushNotices() {
    if (!sb || !cache.profile) return;
    const { data } = await sb.from("notices").select("*").eq("user_id", cache.profile.id).order("created_at", { ascending: false });
    if (!data?.length) return;
    data.forEach((n) => toast(n.text, n.kind || "ok"));
    await sb.from("notices").delete().eq("user_id", cache.profile.id);
  }

  async function loadProfile() {
    const { data: sessionData } = await sb.auth.getSession();
    const user = sessionData.session?.user;
    if (!user) {
      cache.profile = null;
      cache.orders = [];
      cache.bookings = [];
      return;
    }
    const { data } = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
    cache.profile = data ? { id: data.id, name: data.name, email: user.email, phone: data.phone, role: data.role } : null;
  }

  async function bootData() {
    ui.loading = true;
    render();
    try {
      await loadProfile();
      await refreshPublic();
      await refreshPrivate();
      await flushNotices();
    } catch (error) {
      toast(errMsg(error, "Could not reach the maison books."), "err");
    }
    ui.loading = false;
    lastPrivateStamp = privateStamp();
    startLiveDesk();
    render();
  }

  let liveTimer = 0;
  let lastPrivateStamp = "";

  function privateStamp() {
    return cache.orders.map((o) => `${o.id}:${o.status}:${o.bargainStatus}`).join("|");
  }

  function startLiveDesk() {
    if (liveTimer) return;
    liveTimer = window.setInterval(async () => {
      if (!sb || !cache.profile) return;
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      await refreshPrivate();
      const stamp = privateStamp();
      if (stamp === lastPrivateStamp) return;
      lastPrivateStamp = stamp;
      render();
    }, 12000);
  }

  function layout(content) {
    const { path } = getRoute();
    const user = currentUser();
    const cartN = user ? cartFor().length : 0;
    const profileN = profileAlerts();
    const deskN = deskAlerts();
    const links = [
      ["#/", "Maison", path === "/"],
      ["#/services", "Atelier", path === "/services"],
      ["#/book", "Reserve", path === "/book"],
      ["#/reviews", "Notices", path === "/reviews"],
      ["#/contact", "Visit", path === "/contact"],
    ];
    if (user) links.push(["#/profile", "Profile", path === "/profile"]);
    else links.push(["#/account", "Sign in", path === "/account"]);
    if (isAdmin()) links.push(["#/admin", "Desk", path.startsWith("/admin")]);
    const v = voice();
    const you = firstName(user);
    return `
      <header class="nav">
        <div class="nav-inner">
          <a href="#/" class="brand">
            <strong>Maison Aurélia</strong>
            <span>${esc(v.brandLine)}</span>
          </a>
          <button class="menu-btn" type="button" data-action="menu">Menu</button>
          <nav class="nav-links ${ui.menuOpen ? "open" : ""}">
            ${links.map(([href, label, on]) => {
              let extra = "";
              if (href === "#/book") extra = navBadge(cartN, "Items in your cart");
              if (href === "#/profile") extra = navBadge(profileN, "A bargain needs you");
              if (href === "#/admin") extra = navBadge(deskN, "New bookings at the desk");
              return `<a href="${href}" class="${on ? "active" : ""}">${label}${extra}</a>`;
            }).join("")}
            ${user ? `<button type="button" class="chip" data-action="logout-user">Sign out</button>` : ""}
          </nav>
        </div>
      </header>
      <div class="wish-ribbon"><p>${esc(v.ribbon(you, nextUpcoming()))}</p></div>
      ${content}
      <footer class="footer">
        <div class="footer-inner">
          <div>
            <div class="brand"><strong>Maison Aurélia</strong><span>14 Pali Hill, Bandra West, Mumbai 400050</span></div>
            <p class="lede" style="margin-top:16px">${esc(v.footer)}</p>
          </div>
          <div>
            <div class="eyebrow">Hours</div>
            <p>Tue–Sun · 10:00 – 20:00</p>
            <p>Monday closed, except bridal</p>
          </div>
          <div>
            <div class="eyebrow">Concierge</div>
            <p>+91 22 2648 1900</p>
            <p>hello@maisonaurelia.in</p>
            <p>Valet at the jackfruit gate</p>
          </div>
        </div>
      </footer>
      ${ui.cancelId ? cancelModal() : ""}`;
  }

  function cancelModal() {
    return `<div class="modal-back">
      <div class="modal-card card card-body">
        <h3>Cancel this slot?</h3>
        <p class="lede">The chair returns to the book. If this was a cart of several rituals, only this slot is released unless it is the last one.</p>
        <div class="cta-row" style="justify-content:flex-start">
          <button class="btn btn-danger" type="button" data-action="cancel-yes">Yes, cancel</button>
          <button class="btn btn-ghost" type="button" data-action="cancel-no">Keep it</button>
        </div>
      </div>
    </div>`;
  }

  function viewSetup() {
    return `
      <section class="section wrap setup" style="max-width:680px">
        <div class="eyebrow">Connect the maison books</div>
        <h1>Supabase is not configured yet.</h1>
        <p class="lede">Create a free project, run the SQL, then paste your keys into <code>config.js</code> and refresh.</p>
        <ol class="lede">
          <li>Open <strong>supabase.com</strong> and create a project.</li>
          <li>SQL Editor → run <code>supabase/schema.sql</code>.</li>
          <li>Authentication → Email → turn <strong>Confirm email</strong> off.</li>
          <li>Settings → API → copy URL and anon key into <code>config.js</code>.</li>
          <li>Sign up on this site as <code>admin@maisonaurelia.in</code> to open the desk.</li>
        </ol>
      </section>`;
  }

  function viewHome() {
    const featured = themedFeatured();
    const rating = averageRating();
    const v = voice();
    const you = firstName();
    return layout(`
      <section class="hero">
        <div class="hero-bg"></div>
        <div class="hero-copy">
          <div class="eyebrow">${esc(v.heroEyebrow)}</div>
          <h1>${esc(v.heroTitle(you))}</h1>
          <p>${esc(v.heroLede(you))}</p>
          <div class="cta-row">
            <a class="btn btn-gold" href="${currentUser() ? "#/book" : "#/account"}">${esc(v.cta)}</a>
            <a class="btn btn-ghost" href="#/services">${esc(v.ctaGhost)}</a>
          </div>
        </div>
      </section>
      <section class="wrap">
        <div class="trust">
          <div><strong>2014</strong><span>Opened on Pali Hill</span></div>
          <div><strong>12</strong><span>Private chairs</span></div>
          <div><strong>${rating ? rating.toFixed(1) : "—"}</strong><span>${reviewCount() ? `${reviewCount()} notices` : "Guest book"}</span></div>
          <div><strong>By appt.</strong><span>No walk-in floor</span></div>
        </div>
      </section>
      <section class="section wrap">
        <div class="section-head">
          <div>
            <div class="ornament">${esc(v.menuOrnament)}</div>
            <h2>${esc(v.menuTitle)}</h2>
          </div>
          <p class="lede" style="max-width:340px">${esc(v.menuLede)}</p>
        </div>
        <div class="grid cards-3">
          ${featured.map((s) => `
            <article class="card">
              ${media(s.image, s.name)}
              <div class="card-body">
                <span class="pill">${esc(s.category)}</span>
                <h3>${esc(s.name)}</h3>
                ${starRow(averageRating(s.id), reviewCount(s.id))}
                <p class="lede">${esc(s.description)}</p>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                  <span class="price">${inr(s.price)}</span>
                  <button class="btn btn-ghost" type="button" data-action="add-cart" data-id="${s.id}">${currentUser() ? "Add" : "Sign in to book"}</button>
                </div>
              </div>
            </article>`).join("")}
        </div>
      </section>
      <section class="section wrap">
        <div class="section-head">
          <div>
            <div class="ornament">The floor</div>
            <h2>${esc(v.floorTitle)}</h2>
          </div>
        </div>
        <div class="artists">
          ${ARTISTS.map((a) => `
            <article class="card artist">
              ${media(a.image, a.name)}
              <div class="card-body">
                <span class="pill">${esc(a.role)}</span>
                <h3>${esc(a.name)}</h3>
                <p class="lede">${esc(a.bio)}</p>
              </div>
            </article>`).join("")}
        </div>
      </section>
      <section class="section wrap">
        <div class="gallery">
          <img src="./images/gallery-1.jpg" alt="The garden-court chairs" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'" />
          <div class="grid" style="gap:14px">
            <img src="./images/gallery-2.jpg" alt="Colour suite" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'" />
            <img src="./images/gallery-3.jpg" alt="Spa oils" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'" />
          </div>
        </div>
      </section>`);
  }

  function viewServices() {
    const v = voice();
    const you = firstName();
    const list = ui.serviceFilter === "All"
      ? cache.services
      : cache.services.filter((s) => s.category === ui.serviceFilter);
    const logged = Boolean(currentUser());
    return layout(`
      <section class="section wrap">
        <div class="section-head">
          <div>
            <div class="ornament">${esc(v.menuOrnament)}</div>
            <h2>${you ? `${esc(you)}, this is the floor today.` : esc(v.menuTitle)}</h2>
          </div>
          <p class="lede">${esc(v.menuLede)}</p>
        </div>
        <div class="filters">
          ${["All", ...CATEGORIES].map((c) => `<button class="chip ${ui.serviceFilter === c ? "on" : ""}" data-action="filter" data-cat="${c}">${c}</button>`).join("")}
        </div>
        ${list.length === 0
          ? `<p class="lede">This collection is being rewritten.</p>`
          : `<div class="grid cards-3">${list.map((s) => `
              <article class="card">
                ${media(s.image, s.name)}
                <div class="card-body">
                  <span class="pill">${esc(s.category)}</span>
                  <h3>${esc(s.name)}</h3>
                  <p class="lede">${esc(s.description)}</p>
                  ${starRow(averageRating(s.id), reviewCount(s.id))}
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                    <span class="price">${inr(s.price)}</span>
                    <button class="btn btn-gold" type="button" data-action="add-cart" data-id="${s.id}">${logged ? "Add to cart" : "Sign in to book"}</button>
                  </div>
                </div>
              </article>`).join("")}</div>`}
      </section>`);
  }

  function viewBook() {
    const user = currentUser();
    if (!user) {
      return layout(`
        <section class="section wrap" style="max-width:560px">
          <div class="eyebrow">${esc(voice().shortWish || "Members")}</div>
          <h2>${esc(voice().shortWish ? `${voice().shortWish}. Sign in to hold a chair.` : "Sign in to hold a chair.")}</h2>
          <p class="lede">${esc(voice().bookNote)} The menu is public. Slots are held after you sign in.</p>
          <a class="btn btn-gold" href="#/account">Sign in or create a profile</a>
        </section>`);
    }
    const { params } = getRoute();
    const requested = params.get("service");
    let cart = cartFor();
    if (requested && !cart.some((i) => i.serviceId === requested) && cache.services.some((s) => s.id === requested)) {
      cart = [...cart, { serviceId: requested, date: todayIso() }];
      saveCart(cart);
    }
    const lines = cart.map((item) => ({ ...item, service: cache.services.find((s) => s.id === item.serviceId) })).filter((l) => l.service);
    const total = lines.reduce((sum, l) => sum + l.service.price, 0);
    const pct = maxBargainPercent(total);
    const floor = minOffer(total);
    if (!lines.length) {
      return layout(`
        <section class="section wrap">
          <div class="eyebrow">Your cart</div>
          <h2>Nothing held yet.</h2>
          <p class="lede">Add a cut, a facial, or a full bridal morning from the menu, then choose a day for the slot.</p>
          <a class="btn btn-gold" href="#/services">Browse the menu</a>
        </section>`);
    }
    return layout(`
      <section class="section wrap">
        <div class="section-head"><div><div class="ornament">Reserve</div><h2>${esc(voice().bookTitle)}</h2>
          <p class="lede">${esc(firstName() ? `${firstName()}, ${voice().bookNote}` : voice().bookNote)}</p></div></div>
        <form class="card card-body form" data-form="checkout">
          ${lines.map((line, idx) => `
            <article class="card card-body" style="box-shadow:none">
              <div style="display:flex;justify-content:space-between;gap:12px;align-items:start">
                <div>
                  <span class="pill">${esc(line.service.category)}</span>
                  <h3>${esc(line.service.name)}</h3>
                  <p class="price">${inr(line.service.price)}</p>
                </div>
                <button class="btn btn-danger" type="button" data-action="cart-remove" data-id="${esc(line.serviceId)}">Remove</button>
              </div>
              <p class="eyebrow">Choose a day</p>
              ${daySlotGrid(line, idx)}
              <input type="hidden" name="date-${idx}" value="${esc(line.date || "")}" />
              <label>Another date <input type="date" name="date-pick-${idx}" min="${todayIso()}" value="${esc(line.date || "")}" /></label>
              ${line.date ? hourSlotGrid(line, idx) : `<p class="lede">Pick a day first, then the hour you want to arrive.</p>`}
              <input type="hidden" name="time-${idx}" value="${esc(line.time || "")}" />
            </article>`).join("")}
          <label>Notes for the artist <textarea name="notes"></textarea></label>
          <div class="bargain-box">
            <div class="eyebrow">Atelier total</div>
            <p class="price">${inr(total)}</p>
            <p class="lede">Settled at the desk after your visit — cash, card or UPI. No payment is taken online.</p>
            ${pct
              ? `<p class="lede">You may offer a courtesy bargain up to ${pct}% (not below ${inr(floor)}). The desk must accept it.</p>
                 <label>Your offer (INR)
                   <input type="number" name="offeredTotal" min="${floor}" max="${total}" value="${esc(ui.checkoutOffer || String(total))}" />
                 </label>`
              : `<p class="lede">Bargains open once the cart is above ${inr(10000)}.</p>`}
          </div>
          ${ui.formMsg ? `<div class="notice ${ui.formMsg.kind}">${esc(ui.formMsg.text)}</div>` : ""}
          <button class="btn btn-gold" type="submit">Request reservation</button>
        </form>
      </section>`);
  }

  function viewReviews() {
    return layout(`
      <section class="section wrap">
        <div class="section-head">
          <div><div class="ornament">Guest book</div><h2>${esc(voice().noticesTitle)}</h2></div>
          <a class="btn btn-ghost" href="${currentUser() ? "#/profile" : "#/account"}">${currentUser() ? "Review a past visit" : "Sign in to review"}</a>
        </div>
        <div class="grid">
          ${cache.reviews.length === 0 ? `<p class="lede">The book is still new.</p>` : cache.reviews.map((r) => `
            <article class="card card-body">
              ${starsFixed(r.rating)}
              <h3>${esc(r.guestName)}</h3>
              <p class="pill">${esc(r.serviceName)}</p>
              <p class="lede">${esc(r.comment)}</p>
              <p class="eyebrow">${formatDate(String(r.createdAt).slice(0, 10))}</p>
            </article>`).join("")}
        </div>
      </section>`);
  }

  function viewContact() {
    return layout(`
      <section class="section wrap">
        <div class="section-head">
          <div>
            <div class="ornament">Visit</div>
            <h2>${esc(voice().visitTitle)}</h2>
          </div>
        </div>
        <div class="grid cards-2">
          <article class="card card-body">
            <h3>The house</h3>
            <p>14 Pali Hill, Bandra West, Mumbai 400050</p>
            <p>Concierge · +91 22 2648 1900</p>
            <p>hello@maisonaurelia.in</p>
            <p class="lede">${esc(voice().visitLede)}</p>
            <table class="hours-table">
              <tr><td>Tuesday–Sunday</td><td>10:00 – 20:00</td></tr>
              <tr><td>Monday</td><td>Bridal only</td></tr>
            </table>
          </article>
          <article class="card" style="min-height:320px;overflow:hidden">
            <img src="./images/entrance.jpg" alt="Entrance" style="height:100%;object-fit:cover" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'" />
          </article>
        </div>
      </section>`);
  }

  function viewAccount() {
    if (currentUser()) {
      navigate("/profile");
      return "<p></p>";
    }
    return layout(`
      <section class="section wrap" style="max-width:520px">
        <div class="eyebrow">${esc(voice().shortWish || "Guest book")}</div>
        <h2>${esc(ui.accountMode === "login" ? voice().accountLogin : voice().accountRegister)}</h2>
        <div class="tabs-inline">
          <button class="chip ${ui.accountMode === "login" ? "on" : ""}" type="button" data-action="account-mode" data-mode="login">Sign in</button>
          <button class="chip ${ui.accountMode === "register" ? "on" : ""}" type="button" data-action="account-mode" data-mode="register">Create profile</button>
        </div>
        ${ui.accountMode === "login"
          ? `<form class="card card-body form" data-form="user-login">
              <label>Email <input type="email" name="email" required /></label>
              <label>Password <input type="password" name="pass" required /></label>
              ${ui.loginError ? `<div class="notice err">${esc(ui.loginError)}</div>` : ""}
              <button class="btn btn-gold" type="submit">Enter</button>
            </form>`
          : `<form class="card card-body form" data-form="register">
              <label>Full name <input name="name" required /></label>
              <label>Email <input type="email" name="email" required /></label>
              <label>Mobile <input name="phone" inputmode="numeric" required /></label>
              <label>Password <input type="password" name="pass" minlength="6" required /></label>
              ${ui.loginError ? `<div class="notice err">${esc(ui.loginError)}</div>` : ""}
              <button class="btn btn-gold" type="submit">Create profile</button>
            </form>`}
      </section>`);
  }

  function bookingMoment(b) {
    const t = String(b.time || "");
    if (/^\d{1,2}:\d{2}$/.test(t)) {
      const [h, m] = t.split(":");
      return new Date(`${b.date}T${h.padStart(2, "0")}:${m}:00`);
    }
    return new Date(`${b.date}T23:59:00`);
  }

  function slotLabel(b) {
    const clock = /^\d{1,2}:\d{2}$/.test(String(b.time || "")) ? formatClock(b.time) : "";
    return clock ? `${formatDate(b.date)} · ${clock}` : formatDate(b.date);
  }

  function isUpcoming(b) {
    const order = orderOf(b);
    if (!order || order.status === "cancelled" || b.status === "cancelled" || b.status === "completed") return false;
    if (order.bargainStatus === "rejected") return false;
    return bookingMoment(b).getTime() >= Date.now() - 60_000;
  }

  function isPastBooking(b) {
    if (b.status === "cancelled") return false;
    const order = orderOf(b);
    if (order?.bargainStatus === "rejected" && order.status === "pending") return false;
    return b.status === "completed" || bookingMoment(b).getTime() < Date.now() - 60_000;
  }

  function canReview(user, booking) {
    if (!user || !booking || booking.status !== "completed") return false;
    return !hasReviewedService(user.id, booking.serviceId);
  }

  function reviewHint(user, booking) {
    if (booking.status !== "completed") return "Reviews open once the desk marks this visit completed.";
    if (hasReviewedService(user.id, booking.serviceId)) return "You have already rated this ritual.";
    return "";
  }

  function viewProfile() {
    const user = currentUser();
    if (!user) {
      navigate("/account");
      return "<p></p>";
    }
    const mine = cache.bookings.filter((b) => b.userId === user.id);
    const upcoming = mine.filter(isUpcoming);
    const past = mine.filter(isPastBooking);
    const reviewing = past.find((b) => b.id === ui.reviewBookingId);
    markAcceptedBargainsSeen();
    const needsAgree = cache.orders.filter((o) => o.userId === user.id && o.bargainStatus === "rejected" && o.status === "pending");
    const heldBack = new Set(needsAgree.map((o) => o.id));
    const liveUpcoming = upcoming.filter((b) => !heldBack.has(b.orderId));
    return layout(`
      <section class="section wrap">
        <div class="section-head">
          <div>
            <div class="ornament">${esc(voice().profileOrnament)}</div>
            <h2>${esc(voice().shortWish ? `${voice().shortWish}, ${firstName(user)}` : user.name)}</h2>
            <p class="lede">${esc(hourPhrase())} · ${esc(user.email)} · ${esc(user.phone)}</p>
          </div>
          <a class="btn btn-gold" href="#/book">New reservation</a>
        </div>
        ${needsAgree.map((order) => {
          const items = mine.filter((b) => b.orderId === order.id && b.status !== "cancelled");
          return `<article class="card card-body booking-card">
            <div class="booking-head">
              <div class="booking-who">
                <h3>The desk declined your bargain</h3>
                <p class="lede">You offered ${inr(order.offeredTotal)} on a ${inr(order.catalogTotal)} cart. The slot is held only if you agree to the atelier price.</p>
              </div>
              ${statusSeal("pending", "rejected")}
            </div>
            <ul class="order-items">${items.map((b) => `<li>${esc(b.serviceName)} · ${esc(slotLabel(b))}</li>`).join("")}</ul>
            <p class="lede">Usual price: <strong>${inr(order.catalogTotal)}</strong>. Pay at the desk after the visit.</p>
            <div class="cta-row" style="justify-content:flex-start">
              <button class="btn btn-gold" type="button" data-action="agree-price" data-id="${order.id}">Agree to ${inr(order.catalogTotal)}</button>
              <button class="btn btn-danger" type="button" data-action="decline-price" data-id="${order.id}">Release the slot</button>
            </div>
          </article>`;
        }).join("")}
        <h3>Upcoming</h3>
        ${liveUpcoming.length === 0 ? `<p class="lede">${needsAgree.length ? "Nothing else on the floor until you answer the desk." : "Nothing on the floor yet."}</p>` : liveUpcoming.map((b) => {
          const order = orderOf(b);
          return `<article class="card card-body booking-card">
            <div class="booking-head">
              <div class="booking-who">
                <h3>${esc(b.serviceName)}</h3>
                ${order?.bargainStatus === "pending" ? `<p class="lede">Bargain with the desk</p>` : ""}
              </div>
              ${statusSeal(order?.status || b.status, order?.bargainStatus)}
            </div>
            <p>${esc(slotLabel(b))}</p>
            <p class="lede">${inr(b.listedPrice)}${order && order.bargainStatus === "accepted" ? ` · house accepted ${inr(order.offeredTotal)} for the full cart` : ""}</p>
            <button class="btn btn-danger" type="button" data-action="cancel-open" data-id="${b.id}">Cancel this slot</button>
          </article>`;
        }).join("")}
        <h3 style="margin-top:36px">Past visits</h3>
        ${past.length === 0 ? `<p class="lede">No past visits yet.</p>` : past.map((b) => `
          <article class="card card-body booking-card">
            <div class="booking-head">
              <div class="booking-who"><h3>${esc(b.serviceName)}</h3></div>
              ${statusSeal(b.status)}
            </div>
            <p>${esc(slotLabel(b))}</p>
              ${canReview(user, b)
              ? `<button class="btn btn-gold" type="button" data-action="review-open" data-id="${b.id}">Leave a review</button>`
              : `<p class="lede">${esc(reviewHint(user, b))}</p>`}
          </article>`).join("")}
        ${reviewing ? `
          <form class="card card-body form" data-form="profile-review" style="margin-top:24px">
            <input type="hidden" name="bookingId" value="${esc(reviewing.id)}" />
            <h3>Review ${esc(reviewing.serviceName)}</h3>
            <div class="star-pick">
              ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="${n <= ui.reviewRating ? "on" : ""}" data-action="star" data-n="${n}">★</button>`).join("")}
            </div>
            <label>Your words <textarea name="comment" required></textarea></label>
            <button class="btn btn-gold" type="submit">Publish notice</button>
          </form>` : ""}
      </section>`);
  }

  function viewAdminLogin() {
    if (isAdmin()) {
      navigate("/admin");
      return "<p></p>";
    }
    return layout(`
      <section class="section wrap" style="max-width:480px">
        <div class="eyebrow">Atelier desk</div>
        <h2>Staff entrance</h2>
        <p class="lede">For the floor, not the guest book.</p>
        <form class="card card-body form" data-form="admin-login">
          <label>Email <input type="email" name="email" required /></label>
          <label>Password <input type="password" name="pass" required /></label>
          ${ui.loginError ? `<div class="notice err">${esc(ui.loginError)}</div>` : ""}
          <button class="btn btn-gold" type="submit">Enter</button>
        </form>
      </section>`);
  }

  function themeCard(theme) {
    return `<button type="button" class="theme-card ${cache.themeId === theme.id ? "active" : ""}" data-action="theme" data-id="${theme.id}">
      <div class="swatch ${theme.id}"></div>
      <strong>${esc(theme.name)}</strong>
      <p class="lede">${esc(theme.tagline)}</p>
    </button>`;
  }

  function editingService() {
    return cache.services.find((s) => s.id === ui.editingId) || {
      name: "", category: "Hair", description: "", price: 5000,
      image: "./images/cut.jpg", featured: false,
    };
  }

  function viewAdmin() {
    if (!isAdmin()) {
      navigate("/admin/login");
      return "<p></p>";
    }
    const deskN = deskAlerts();
    const pending = deskN;
    const avg = averageRating();
    const s = editingService();
    let main = "";
    if (ui.adminTab === "home") {
      main = `
        <h2>Overview</h2>
        <div class="stats">
          <article class="card card-body stat"><div class="eyebrow">Services</div><div class="price">${cache.services.length}</div></article>
          <article class="card card-body stat"><div class="eyebrow">New bookings</div><div class="price">${pending}</div></article>
          <article class="card card-body stat"><div class="eyebrow">Reviews</div><div class="price">${cache.reviews.length}</div></article>
          <article class="card card-body stat"><div class="eyebrow">House rating</div><div class="price">${avg ? avg.toFixed(1) : "—"}</div></article>
        </div>
        <p class="lede">Current visage: ${esc(THEMES.find((t) => t.id === cache.themeId)?.name)}. Payment is taken at the desk, not here.</p>`;
    } else if (ui.adminTab === "services") {
      main = `
        <div class="section-head"><h2>Services</h2>
          <button class="btn btn-ghost" type="button" data-action="service-new">New service</button>
        </div>
        <form class="card card-body form" data-form="service" style="margin-bottom:24px">
          <h3>${ui.editingId ? "Edit service" : "Publish service"}</h3>
          <label>Name <input name="name" value="${esc(s.name)}" required /></label>
          <label>Category <select name="category">${CATEGORIES.map((c) => `<option ${c === s.category ? "selected" : ""}>${c}</option>`).join("")}</select></label>
          <label>Description <textarea name="description" required>${esc(s.description)}</textarea></label>
          <label>Price (INR) <input type="number" min="1" name="price" value="${s.price}" required /></label>
          <label>Image path or URL <input name="image" value="${esc(s.image)}" placeholder="./images/cut.jpg" /></label>
          <label style="text-transform:none;letter-spacing:0;display:flex;gap:8px;align-items:center">
            <input type="checkbox" name="featured" ${s.featured ? "checked" : ""} /> Featured on the maison homepage
          </label>
          <button class="btn btn-gold" type="submit">${ui.editingId ? "Save changes" : "Publish"}</button>
        </form>
        <div class="table-wrap card"><table>
          <thead><tr><th>Name</th><th>Category</th><th>Price</th><th></th></tr></thead>
          <tbody>${cache.services.map((svc) => `
            <tr>
              <td>${esc(svc.name)}</td><td>${esc(svc.category)}</td><td>${inr(svc.price)}</td>
              <td>
                <button class="btn btn-ghost" data-action="service-edit" data-id="${svc.id}">Edit</button>
                <button class="btn btn-danger" data-action="service-remove" data-id="${svc.id}">Remove</button>
              </td>
            </tr>`).join("")}</tbody>
        </table></div>`;
    } else if (ui.adminTab === "bookings") {
      main = `<h2>Bookings</h2>${cache.orders.length === 0 ? `<p class="lede">No reservations yet.</p>` : cache.orders.map((order) => {
        const items = cache.bookings.filter((b) => b.orderId === order.id);
        return `<article class="card card-body booking-card" style="margin-bottom:14px">
          <div class="booking-head">
            <div class="booking-who">
              <h3>${esc(order.guestName)}</h3>
              <p class="lede">${esc(order.email)} · ${esc(order.phone)}</p>
            </div>
            ${statusSeal(order.status, order.bargainStatus)}
          </div>
          <ul class="order-items">${items.map((b) => `<li>${esc(b.serviceName)} · ${esc(slotLabel(b))} · ${inr(b.listedPrice)}</li>`).join("")}</ul>
          <p>Catalogue ${inr(order.catalogTotal)}${order.offeredTotal !== order.catalogTotal ? ` · guest offer ${inr(order.offeredTotal)}` : ""}</p>
          ${(() => {
            const note = bargainDeskNote(order);
            const acts = order.bargainStatus === "pending" && order.status !== "cancelled"
              ? `<div class="cta-row" style="justify-content:flex-start;margin-top:8px">
                  <button class="btn btn-gold" type="button" data-action="bargain-accept" data-id="${order.id}">Accept bargain</button>
                  <button class="btn btn-ghost" type="button" data-action="bargain-reject" data-id="${order.id}">Decline bargain</button>
                </div>`
              : "";
            return `${note ? `<p class="lede">${esc(note)}</p>` : ""}${acts}`;
          })()}
          ${guestReleasedBargain(order) ? "" : `<p class="eyebrow">Status</p>`}
          ${statusButtons(order)}
        </article>`;
      }).join("")}`;
    } else if (ui.adminTab === "reviews") {
      main = `<h2>Reviews</h2>${cache.reviews.length === 0 ? `<p class="lede">No guest notices yet.</p>` : `
        <div class="grid">${cache.reviews.map((r) => `
          <article class="card card-body">
            ${starsFixed(r.rating)}
            <h3>${esc(r.guestName)} · ${esc(r.serviceName)}</h3>
            <p class="lede">${esc(r.comment)}</p>
            <button class="btn btn-danger" data-action="review-remove" data-id="${r.id}">Remove</button>
          </article>`).join("")}</div>`}`;
    } else {
      const dual = THEMES.filter((t) => t.kind === "dual");
      const festival = THEMES.filter((t) => t.kind === "festival");
      main = `
        <div class="eyebrow">Dual theme</div>
        <h2>Maison visages</h2>
        <div class="theme-grid" style="margin-bottom:36px;grid-template-columns:repeat(2,1fr)">${dual.map(themeCard).join("")}</div>
        <div class="eyebrow">Quick theme tab</div>
        <h2>Festival looks</h2>
        <div class="theme-grid">${festival.map(themeCard).join("")}</div>`;
    }
    return `
      <div class="admin-shell">
        <aside class="side">
          <div class="brand" style="margin-bottom:24px"><strong>Desk</strong><span>Maison control</span></div>
          ${[
            ["home", "Overview"],
            ["services", "Services"],
            ["bookings", "Bookings"],
            ["reviews", "Reviews"],
            ["themes", "Themes"],
          ].map(([id, label]) => {
            const extra = id === "bookings" ? navBadge(deskN, "New bookings") : "";
            return `<button type="button" class="${ui.adminTab === id ? "on" : ""}" data-action="tab" data-tab="${id}">${label}${extra}</button>`;
          }).join("")}
          <a class="btn btn-ghost" href="#/" style="margin-top:16px;display:block;text-align:center">View site</a>
          <button type="button" data-action="logout-user" style="margin-top:8px">Sign out</button>
        </aside>
        <main class="admin-main">${main}</main>
      </div>`;
  }

  function render() {
    document.documentElement.setAttribute("data-theme", cache.themeId);
    document.title = voice().pageTitle;
    const root = document.getElementById("app");
    if (!configured()) {
      root.innerHTML = viewSetup();
      paintFx();
      return;
    }
    const { path } = getRoute();
    const pages = {
      "/": viewHome,
      "/services": viewServices,
      "/book": viewBook,
      "/reviews": viewReviews,
      "/contact": viewContact,
      "/account": viewAccount,
      "/profile": viewProfile,
      "/admin/login": viewAdminLogin,
      "/admin": viewAdmin,
    };
    const view = pages[path] || viewHome;
    if (!pages[path] && path !== "/") navigate("/");
    root.innerHTML = view();
    paintFx();
    paintChat();
    prefetchHourOccupancy();
  }

  function prefetchHourOccupancy() {
    if (getRoute().path !== "/book" || !currentUser() || !sb) return;
    const dates = [...new Set(cartFor().map((i) => i.date).filter(Boolean))];
    const missing = dates.filter((d) => cache.occupancy[d] == null);
    if (!missing.length) return;
    Promise.all(missing.map((d) => ensureOccupancy(d, true))).then(() => render());
  }

  function daySlotGrid(line, idx) {
    return `<div class="slot-grid day-grid">
      ${upcomingDays(14).map((date) => {
        const d = new Date(`${date}T12:00:00`);
        const wd = d.toLocaleDateString("en-IN", { weekday: "short" });
        const label = d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
        return `<button type="button" class="slot-box ${line.date === date ? "on" : ""}" data-action="pick-date" data-idx="${idx}" data-date="${date}" aria-pressed="${line.date === date ? "true" : "false"}" aria-label="${esc(label)}, ${esc(wd)}">
          <span class="t">${esc(label)}</span>
          <span class="n">${esc(wd)}</span>
        </button>`;
      }).join("")}
    </div>`;
  }

  function hourSlotGrid(line, idx) {
    const rush = line.time ? rushCopy(seatsLeft(line.date, line.time, idx)) : "";
    return `
      <p class="eyebrow" style="margin-top:16px">What time will you arrive?</p>
      <div class="slot-grid hour-grid">
        ${TIME_SLOTS.map((time) => {
          const n = hourLoad(line.date, time);
          const locked = slotLocked(line.date, time, idx);
          const left = seatsLeft(line.date, time, idx);
          const scarce = !locked && left > 0 && left <= 2;
          const mine = slotKey(line.time) === slotKey(time);
          const hint = locked ? "held" : scarce ? (left === 1 ? "Last chair" : "2 left") : mine ? "yours" : "";
          return `<button type="button" class="slot-box load-${loadTone(n)} ${mine ? "on" : ""} ${locked ? "locked" : ""} ${scarce ? "rush" : ""}" data-action="pick-time" data-idx="${idx}" data-time="${time}" ${locked ? "disabled" : ""} aria-pressed="${mine ? "true" : "false"}" aria-label="${esc(formatClock(time))}${hint ? `, ${hint}` : ""}">
            <span class="t">${esc(formatClock(time))}</span>
            ${hint ? `<span class="n">${esc(hint)}</span>` : `<span class="n">open</span>`}
          </button>`;
        }).join("")}
      </div>
      <p class="slot-legend"><span class="load-green">Open</span><span class="load-mint">Held</span><span class="load-yellow">Filling</span><span class="load-orange">Busy</span><span class="load-red">Full</span></p>
      ${rush ? `<p class="slot-rush">${esc(rush)}</p>` : ""}`;
  }

  function persistFormValues(form) {
    const snapshot = {};
    form.querySelectorAll("input, select, textarea").forEach((el) => {
      if (!el.name) return;
      if (el.type === "checkbox") snapshot[el.name] = el.checked;
      else snapshot[el.name] = el.value;
    });
    return snapshot;
  }

  function restoreForm(name, values) {
    const form = document.querySelector(`form[data-form="${name}"]`);
    if (!form) return;
    Object.entries(values).forEach(([key, val]) => {
      const field = form.elements[key];
      if (!field) return;
      if (field.type === "checkbox") field.checked = Boolean(val);
      else field.value = val;
    });
  }

  async function addToCart(serviceId) {
    const user = currentUser();
    if (!user) {
      sessionStorage.setItem("maison-next", `#/book?service=${encodeURIComponent(serviceId)}`);
      toast("Please sign in to hold a chair.", "err");
      navigate("/account");
      return;
    }
    if (!/^[0-9a-f-]{36}$/i.test(String(serviceId || ""))) return;
    const service = cache.services.find((s) => s.id === serviceId);
    if (!service) {
      toast("That service is no longer on the menu.", "err");
      return;
    }
    const cart = cartFor();
    if (cart.some((item) => item.serviceId === serviceId)) {
      toast("Already in your cart.", "err");
      navigate("/book");
      return;
    }
    cart.push({ serviceId, date: todayIso(), time: "" });
    saveCart(cart);
    toast(`${service.name} added to your cart.`);
    render();
  }

  async function checkout(data) {
    const user = currentUser();
    if (!user) return { ok: false, error: "Please sign in first." };
    const cart = cartFor();
    const lines = cart.map((item, idx) => ({
      service: cache.services.find((s) => s.id === item.serviceId),
      date: data[`date-${idx}`] || data[`date-pick-${idx}`] || item.date,
      time: data[`time-${idx}`] || item.time,
    }));
    if (lines.some((l) => !l.service)) return { ok: false, error: "A service in your cart is no longer offered." };
    if (!lines.length) return { ok: false, error: "Your cart is empty." };
    const dates = [...new Set(lines.map((l) => l.date).filter(Boolean))];
    await Promise.all(dates.map((d) => ensureOccupancy(d, true)));
    const seen = new Set();
    for (const [idx, line] of lines.entries()) {
      if (!line.date) return { ok: false, error: "Choose a day for every ritual." };
      if (!TIME_SLOTS.includes(line.time)) return { ok: false, error: `${line.service.name}: choose an arrival hour.` };
      if (line.date < todayIso()) return { ok: false, error: "Every slot must be today or later." };
      if (slotLocked(line.date, line.time, idx)) {
        return { ok: false, error: `${line.service.name} cannot take that hour — it is already held.` };
      }
      const stamp = `${line.date}|${line.time}|${line.service.id}`;
      if (seen.has(stamp)) return { ok: false, error: "That ritual is already on this hour." };
      seen.add(stamp);
    }
    const catalogTotal = lines.reduce((sum, l) => sum + l.service.price, 0);
    const floor = minOffer(catalogTotal);
    let offeredTotal = catalogTotal;
    let bargainStatus = "none";
    if (maxBargainPercent(catalogTotal) > 0 && data.offeredTotal !== "" && data.offeredTotal != null) {
      offeredTotal = Number(data.offeredTotal);
      if (Number.isNaN(offeredTotal)) return { ok: false, error: "Enter a valid bargain amount." };
      if (offeredTotal > catalogTotal) return { ok: false, error: "An offer cannot exceed the atelier price." };
      if (offeredTotal < floor) return { ok: false, error: `The deepest courtesy on this cart is ${inr(floor)}.` };
      if (offeredTotal < catalogTotal) bargainStatus = "pending";
      else offeredTotal = catalogTotal;
    }
    const { data: order, error: orderErr } = await sb.from("orders").insert({
      user_id: user.id,
      guest_name: user.name,
      email: user.email,
      phone: user.phone,
      notes: String(data.notes || "").trim().slice(0, 400),
      catalog_total: catalogTotal,
      offered_total: offeredTotal,
      bargain_status: bargainStatus,
      status: "pending",
    }).select().single();
    if (orderErr) return { ok: false, error: errMsg(orderErr, "Could not send the reservation.") };
    const rows = lines.map((line) => ({
      order_id: order.id,
      user_id: user.id,
      service_id: line.service.id,
      service_name: line.service.name,
      date: line.date,
      time: line.time,
      listed_price: line.service.price,
      status: "pending",
    }));
    const { error: bookErr } = await sb.from("bookings").insert(rows);
    if (bookErr) {
      await sb.from("orders").delete().eq("id", order.id).eq("user_id", user.id).eq("status", "pending");
      return { ok: false, error: errMsg(bookErr, "That day was just taken. Please choose another.") };
    }
    saveCart([]);
    return { ok: true, bargain: bargainStatus === "pending" };
  }

  async function cancelBooking(id) {
    const user = currentUser();
    const booking = cache.bookings.find((b) => b.id === id && b.userId === user?.id);
    if (!booking || !isUpcoming(booking)) {
      toast("That slot cannot be cancelled.", "err");
      return;
    }
    const { error } = await sb.from("bookings").update({ status: "cancelled" }).eq("id", id);
    if (error) {
      toast(errMsg(error, "Could not cancel."), "err");
      return;
    }
    const leftovers = cache.bookings.filter((b) => b.orderId === booking.orderId && b.id !== id && b.status !== "cancelled");
    if (!leftovers.length) {
      await sb.from("orders").update({ status: "cancelled" }).eq("id", booking.orderId);
    }
    toast("That slot has been released.");
    await refreshPublic();
    await refreshPrivate();
    render();
  }

  async function agreeAtelierPrice(orderId) {
    const user = currentUser();
    const order = cache.orders.find((o) => o.id === orderId && o.userId === user?.id);
    if (!order || order.bargainStatus !== "rejected" || order.status !== "pending") {
      toast("That offer cannot be agreed.", "err");
      return;
    }
    const { error } = await sb.from("orders").update({
      bargain_status: "none",
      offered_total: order.catalogTotal,
      status: "pending",
    }).eq("id", order.id);
    if (error) {
      toast(errMsg(error, "Could not agree to the atelier price."), "err");
      return;
    }
    toast(`Agreed. The slot stands at ${inr(order.catalogTotal)}. The desk will confirm.`);
    await refreshPrivate();
    render();
  }

  async function releaseRejectedOrder(orderId) {
    const user = currentUser();
    const order = cache.orders.find((o) => o.id === orderId && o.userId === user?.id);
    if (!order || order.bargainStatus !== "rejected") {
      toast("That slot cannot be released.", "err");
      return;
    }
    await sb.from("bookings").update({ status: "cancelled" }).eq("order_id", order.id).eq("user_id", user.id);
    const { error } = await sb.from("orders").update({ status: "cancelled" }).eq("id", order.id);
    if (error) {
      toast(errMsg(error, "Could not release the slot."), "err");
      return;
    }
    toast("The slot has been released.");
    await refreshPublic();
    await refreshPrivate();
    render();
  }

  function guestReleasedBargain(order) {
    return Boolean(order && order.status === "cancelled" && order.bargainStatus === "rejected");
  }

  async function setOrderStatus(orderId, status) {
    if (!isAdmin() || !BOOKING_STATUSES.includes(status)) return;
    const order = cache.orders.find((o) => o.id === orderId);
    if (order?.status === status) return;
    if (guestReleasedBargain(order)) {
      toast("The guest released this slot. It stays cancelled.", "err");
      return;
    }
    if (order?.bargainStatus === "rejected" && status === "confirmed") {
      toast("The guest must agree to the atelier price before you confirm.", "err");
      return;
    }
    await sb.from("orders").update({ status }).eq("id", orderId);
    if (status === "cancelled") {
      await sb.from("bookings").update({ status }).eq("order_id", orderId);
    } else {
      await sb.from("bookings").update({ status }).eq("order_id", orderId).neq("status", "cancelled");
    }
    await refreshPrivate();
    toast("Reservation updated.");
    render();
  }

  document.addEventListener("click", async (e) => {
    const path = typeof e.composedPath === "function" ? e.composedPath() : [];
    const btn = path.find((node) => node instanceof Element && node.hasAttribute("data-action"));
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === "menu") {
      ui.menuOpen = !ui.menuOpen;
      render();
    }
    if (action === "chat-toggle") {
      toggleChat();
    }
    if (action === "chat-q") {
      sendChat(btn.dataset.q || "");
    }
    if (action === "chat-nav") {
      const to = btn.dataset.to || "/";
      navigate(to);
      ui.chatOpen = false;
      paintChat();
    }
    if (action === "filter") {
      ui.serviceFilter = btn.dataset.cat;
      render();
    }
    if (action === "star") {
      ui.reviewRating = Number(btn.dataset.n);
      const form = btn.closest("form");
      const keep = form ? persistFormValues(form) : null;
      const formName = form?.dataset.form;
      render();
      if (keep && formName) restoreForm(formName, keep);
    }
    if (action === "tab") {
      ui.adminTab = btn.dataset.tab;
      render();
    }
    if (action === "logout-user") {
      await sb?.auth.signOut();
      cache.profile = null;
      toast("Signed out.");
      navigate("/");
      await bootData();
    }
    if (action === "account-mode") {
      ui.accountMode = btn.dataset.mode;
      ui.loginError = "";
      render();
    }
    if (action === "add-cart") addToCart(btn.dataset.id);
    if (action === "pick-date") {
      const idx = Number(btn.dataset.idx);
      const date = btn.dataset.date;
      const cart = cartFor();
      if (!Number.isInteger(idx) || !cart[idx] || !date) return;
      cart[idx].date = date;
      cart[idx].time = "";
      saveCart(cart);
      await ensureOccupancy(date);
      render();
    }
    if (action === "pick-time") {
      const idx = Number(btn.dataset.idx);
      const time = btn.dataset.time;
      const cart = cartFor();
      if (!Number.isInteger(idx) || !cart[idx] || !TIME_SLOTS.includes(time)) return;
      if (slotLocked(cart[idx].date, time, idx)) {
        toast("That hour is already held.", "err");
        return;
      }
      cart[idx].time = time;
      saveCart(cart);
      render();
    }
    if (action === "cart-remove") {
      saveCart(cartFor().filter((i) => i.serviceId !== btn.dataset.id));
      toast("Removed from your cart.");
      render();
    }
    if (action === "review-open") {
      ui.reviewBookingId = btn.dataset.id;
      ui.reviewRating = 5;
      render();
    }
    if (action === "cancel-open") {
      ui.cancelId = btn.dataset.id;
      render();
    }
    if (action === "cancel-no") {
      ui.cancelId = "";
      render();
    }
    if (action === "cancel-yes") {
      const id = ui.cancelId;
      ui.cancelId = "";
      await cancelBooking(id);
    }
    if (action === "agree-price") {
      await agreeAtelierPrice(btn.dataset.id);
    }
    if (action === "decline-price") {
      await releaseRejectedOrder(btn.dataset.id);
    }
    if (action === "set-status") {
      await setOrderStatus(btn.dataset.id, btn.dataset.status);
    }
    if (action === "theme") {
      if (!isAdmin()) return;
      const { error } = await sb.from("site_settings").update({ theme_id: btn.dataset.id }).eq("id", 1);
      if (error) toast(errMsg(error), "err");
      else {
        cache.themeId = btn.dataset.id;
        toast(voice().toast);
        announceTheme();
        render();
      }
    }
    if (action === "service-new") {
      if (!isAdmin()) return;
      ui.editingId = null;
      render();
    }
    if (action === "service-edit") {
      if (!isAdmin()) return;
      ui.editingId = btn.dataset.id;
      render();
    }
    if (action === "service-remove") {
      if (!isAdmin()) return;
      const { error } = await sb.from("services").delete().eq("id", btn.dataset.id);
      if (error) toast("Cannot remove a service that still has hours on the book.", "err");
      else {
        toast("Service removed.");
        ui.editingId = null;
        await refreshPublic();
        render();
      }
    }
    if (action === "review-remove") {
      if (!isAdmin()) return;
      const { error } = await sb.from("reviews").delete().eq("id", btn.dataset.id);
      if (error) toast(errMsg(error), "err");
      else {
        toast("Review removed.");
        await refreshPublic();
        render();
      }
    }
    if (action === "bargain-accept") {
      if (!isAdmin()) return;
      const order = cache.orders.find((o) => o.id === btn.dataset.id);
      if (!order) return;
      await sb.from("orders").update({ bargain_status: "accepted", status: "confirmed" }).eq("id", order.id);
      await sb.from("bookings").update({ status: "confirmed" }).eq("order_id", order.id);
      await sb.from("notices").insert({
        user_id: order.userId,
        text: `The desk accepted your bargain of ${inr(order.offeredTotal)} on a ${inr(order.catalogTotal)} cart. Your slot is confirmed.`,
        kind: "ok",
      });
      toast("Bargain accepted.");
      await refreshPrivate();
      render();
    }
    if (action === "bargain-reject") {
      if (!isAdmin()) return;
      const order = cache.orders.find((o) => o.id === btn.dataset.id);
      if (!order) return;
      await sb.from("orders").update({ bargain_status: "rejected", status: "pending" }).eq("id", order.id);
      await sb.from("bookings").update({ status: "pending" }).eq("order_id", order.id).neq("status", "cancelled");
      await sb.from("notices").insert({
        user_id: order.userId,
        text: `The desk declined your offer of ${inr(order.offeredTotal)}. Open Profile and agree to the atelier price of ${inr(order.catalogTotal)} to keep the slot, or release it.`,
        kind: "err",
      });
      toast("Bargain declined. The guest must agree to the atelier price.");
      await refreshPrivate();
      render();
    }
  }, true);

  document.addEventListener("change", async (e) => {
    const el = e.target;
    if (!(el instanceof HTMLElement)) return;
    if (el.matches("[data-action=order-status]")) {
      if (BOOKING_STATUSES.includes(el.value)) await setOrderStatus(el.dataset.id, el.value);
    }
    if (el.matches("form[data-form=checkout] input, form[data-form=checkout] select")) {
      const form = el.closest("form");
      const offer = form.querySelector("[name=offeredTotal]")?.value;
      if (offer != null) ui.checkoutOffer = String(offer).slice(0, 12);
      const cart = cartFor();
      const dates = [];
      cart.forEach((item, idx) => {
        const date = form.querySelector(`[name=date-pick-${idx}]`)?.value || form.querySelector(`[name=date-${idx}]`)?.value;
        if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
          if (item.date !== date) item.time = "";
          item.date = date;
          dates.push(date);
        }
      });
      saveCart(cart);
      await Promise.all([...new Set(dates)].map((d) => ensureOccupancy(d, true)));
      render();
      const fresh = document.querySelector("form[data-form=checkout]");
      if (fresh) {
        cartFor().forEach((item, idx) => {
          const date = fresh.querySelector(`[name=date-${idx}]`);
          const pick = fresh.querySelector(`[name=date-pick-${idx}]`);
          if (date) date.value = item.date;
          if (pick) pick.value = item.date;
        });
        const offerField = fresh.querySelector("[name=offeredTotal]");
        if (offerField && ui.checkoutOffer) offerField.value = ui.checkoutOffer;
      }
    }
  });

  document.addEventListener("submit", async (e) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement) || !form.dataset.form) return;
    e.preventDefault();
    const kind = form.dataset.form;
    const data = persistFormValues(form);

    if (kind === "admin-login" || kind === "user-login") {
      const email = String(data.email || "").trim().toLowerCase();
      const { error } = await sb.auth.signInWithPassword({ email, password: data.pass || "" });
      if (error) {
        ui.loginError = "Those credentials are not in the book.";
        toast("Sign in failed.", "err");
        render();
        return;
      }
      await loadProfile();
      if (kind === "admin-login" && !isAdmin()) {
        await sb.auth.signOut();
        cache.profile = null;
        ui.loginError = "This profile is not on the desk.";
        render();
        return;
      }
      ui.loginError = "";
      toast(`${voice().botWish(firstName(cache.profile))} Welcome back.`);
      if (chatLog.length) {
        const v = voice();
        chatLog.push({
          role: "bot",
          text: `${v.botWish(firstName(cache.profile))} I can read your book now. ${v.suggest}`,
          chips: [["Upcoming hours", "What are my upcoming reservations?"], ["Menu", "Show the menu"]],
        });
      }
      const next = sessionStorage.getItem("maison-next");
      sessionStorage.removeItem("maison-next");
      await bootData();
      navigate(kind === "admin-login" ? "/admin" : (next ? next.replace(/^#/, "") : "/profile"));
    }

    if (kind === "register") {
      const name = String(data.name || "").trim();
      const email = String(data.email || "").trim().toLowerCase();
      const phone = String(data.phone || "").replace(/\s+/g, "");
      const pass = String(data.pass || "");
      if (!name || !email || !phone) {
        ui.loginError = "Please complete every field.";
        render();
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        ui.loginError = "Please enter a valid email address.";
        render();
        return;
      }
      if (!/^[6-9]\d{9}$/.test(phone)) {
        ui.loginError = "Enter a 10-digit Indian mobile number.";
        render();
        return;
      }
      if (pass.length < 6) {
        ui.loginError = "Password must be at least 6 characters.";
        render();
        return;
      }
      const { data: signData, error } = await sb.auth.signUp({
        email,
        password: pass,
        options: { data: { name, phone } },
      });
      if (error) {
        ui.loginError = errMsg(error, "Could not create a profile.");
        render();
        return;
      }
      if (!signData.session) {
        ui.accountMode = "login";
        ui.loginError = "";
        toast("Profile created. Sign in to continue.");
        render();
        return;
      }
      await loadProfile();
      toast(`${voice().botWish(firstName(cache.profile))} Your maison profile is ready.`);
      const next = sessionStorage.getItem("maison-next");
      sessionStorage.removeItem("maison-next");
      await bootData();
      navigate(next ? next.replace(/^#/, "") : "/profile");
    }

    if (kind === "checkout") {
      const result = await checkout(data);
      if (!result.ok) {
        ui.formMsg = { kind: "err", text: result.error };
        toast(result.error, "err");
        render();
        restoreForm("checkout", data);
        return;
      }
      ui.formMsg = null;
      toast(result.bargain
        ? "Request sent. Your bargain awaits the desk."
        : "Request sent. The desk will confirm your slot.");
      await bootData();
      navigate("/profile");
    }

    if (kind === "chat") {
      const q = String(data.q || "").trim();
      form.reset();
      await sendChat(q);
    }

    if (kind === "profile-review") {
      const user = currentUser();
      const booking = cache.bookings.find((b) => b.id === data.bookingId && b.userId === user?.id);
      if (!user || !booking || !canReview(user, booking)) {
        toast(booking && user ? reviewHint(user, booking) || "That visit cannot be reviewed." : "That visit cannot be reviewed.", "err");
        return;
      }
      const comment = String(data.comment || "").trim().slice(0, 800);
      if (!comment) {
        toast("Please write a few words.", "err");
        return;
      }
      const rating = Math.min(5, Math.max(1, Number(ui.reviewRating) || 5));
      const { error } = await sb.from("reviews").insert({
        user_id: user.id,
        booking_id: booking.id,
        service_id: booking.serviceId,
        service_name: booking.serviceName,
        guest_name: user.name,
        rating,
        comment,
      });
      if (error) {
        toast(/duplicate|unique/i.test(error.message || "") ? "You have already rated this ritual." : errMsg(error), "err");
        return;
      }
      ui.reviewBookingId = "";
      toast("Thank you. Your notice is in the guest book.");
      await refreshPublic();
      render();
    }

    if (kind === "service") {
      if (!isAdmin()) return;
      const image = String(data.image || "").trim();
      if (image && !/^(\.\/images\/[a-z0-9._-]+|https:\/\/)/i.test(image)) {
        toast("Use a local ./images/ path or an https image URL.", "err");
        return;
      }
      const payload = {
        name: String(data.name || "").trim().slice(0, 80),
        category: CATEGORIES.includes(data.category) ? data.category : "Hair",
        description: String(data.description || "").trim().slice(0, 600),
        price: Number(data.price),
        image,
        featured: Boolean(data.featured),
      };
      if (!payload.name || !payload.description || payload.price <= 0) {
        toast("Name, description and price are required.", "err");
        return;
      }
      const { error } = ui.editingId
        ? await sb.from("services").update(payload).eq("id", ui.editingId)
        : await sb.from("services").insert(payload);
      if (error) {
        toast(errMsg(error), "err");
        return;
      }
      toast(ui.editingId ? "Service updated." : "Service published.");
      ui.editingId = null;
      await refreshPublic();
      render();
    }
  });

  window.addEventListener("hashchange", () => {
    ui.menuOpen = false;
    ui.formMsg = null;
    ui.loginError = "";
    render();
  });

  function paintChat() {
    const panel = document.getElementById("aureline-panel");
    const fab = document.getElementById("aureline-fab");
    if (!panel || !fab) return;
    const open = Boolean(ui.chatOpen);
    panel.classList.toggle("open", open);
    fab.classList.toggle("open", open);
    fab.setAttribute("aria-expanded", open ? "true" : "false");
    const v = voice();
    const muse = document.getElementById("aure-muse");
    if (muse) muse.textContent = v.muse;
    const wishEl = document.getElementById("aure-fab-wish");
    if (wishEl) {
      wishEl.textContent = v.shortWish;
      wishEl.hidden = !v.shortWish;
    }
    fab.setAttribute("aria-label", v.shortWish ? `Ask Auréline — ${v.shortWish}` : "Ask Auréline, house muse");
    const log = document.getElementById("aureline-log");
    if (!log) return;
    log.innerHTML = chatLog.map((m) => {
      const chips = (m.chips || []).map(([label, q]) => `<button type="button" data-action="chat-q" data-q="${esc(q)}">${esc(label)}</button>`).join("");
      const links = (m.links || []).map(([label, to]) => `<button type="button" data-action="chat-nav" data-to="${esc(to)}">${esc(label)}</button>`).join("");
      return `<div class="aure-msg ${m.role}"><p>${esc(m.text).replace(/\n/g, "<br>")}</p>${chips || links ? `<div class="aure-chips">${chips}${links}</div>` : ""}</div>`;
    }).join("") + (ui.chatTyping ? `<div class="aure-msg bot typing"><span></span><span></span><span></span></div>` : "");
    log.scrollTop = log.scrollHeight;
  }

  function toggleChat() {
    ui.chatOpen = !ui.chatOpen;
    if (ui.chatOpen) welcomeChat();
    paintChat();
  }

  function pick(key, lines) {
    const list = (lines || []).map((line) => (typeof line === "function" ? line() : line)).filter((line) => line != null && String(line).length);
    if (!list.length) return "";
    if (list.length === 1) return list[0];
    const last = ui.chatSaid[key];
    const pool = list.filter((line) => line !== last);
    const chosen = pool[Math.floor(Math.random() * pool.length)] || list[Math.floor(Math.random() * list.length)];
    ui.chatSaid[key] = chosen;
    return chosen;
  }

  function joinChat(...parts) {
    return parts.filter(Boolean).join("\n\n");
  }

  function listHours(rows) {
    return rows.map((b) => {
      const order = orderOf(b);
      const bargain = order?.bargainStatus === "pending" ? " · bargain still with the desk" : order?.bargainStatus === "accepted" ? " · bargain accepted" : "";
      return `• ${b.serviceName} — ${slotLabel(b)} (${b.status}${bargain})`;
    }).join("\n");
  }

  function welcomeChat() {
    if (chatLog.length) return;
    const user = currentUser();
    const you = firstName(user);
    const v = voice();
    const upcoming = user ? cache.bookings.filter((b) => b.userId === user.id && isUpcoming(b)) : [];
    const openers = you
      ? [
        `${v.botWish(you)} Auréline, on the floor.`,
        `${hourPhrase()}, ${you}. I kept a corner of the desk for you.`,
        `${v.botWish(you)} It is good you opened the maison.`,
        `${you} — I was hoping you would look in.`,
      ]
      : [
        `${v.botWish("")} I am Auréline, the house muse.`,
        "Auréline here. The garden court is open, even if the chairs are not.",
        `${hourPhrase()}. Come in — the menu is public, the hours are not.`,
        "You found the maison. I am Auréline; I keep the book.",
      ];
    let text = joinChat(pick("hi", openers), pick("line", [v.botLine, v.suggest, `${v.botLine} Ask me anything that belongs to a chair.`]));
    if (upcoming.length) {
      text = joinChat(text, pick("up", [
        `I already have you on the book:\n${listHours(upcoming)}`,
        `Your next hour is close. Here is what I am holding:\n${listHours(upcoming)}`,
        `${you ? `${you}, ` : ""}this is waiting for you:\n${listHours(upcoming)}`,
      ]));
    } else if (user) {
      text = joinChat(text, pick("empty", [
        "Nothing of yours is on the floor yet. That is easy to change.",
        `${v.suggest}`,
        "Your book is quiet. Tell me a ritual and I will lay it in the cart.",
      ]));
    } else {
      text = joinChat(text, pick("guest", [
        "Sign in when you want a chair. Until then I can walk you through prices, hours, valet, bargains.",
        "Guests may look. Members hold hours. I can still answer almost anything.",
      ]));
    }
    ui.lastChatTheme = cache.themeId;
    const festChip = v.shortWish ? [[v.shortWish, `Wish me ${v.shortWish}`]] : [];
    chatLog.push({
      role: "bot",
      text,
      chips: user
        ? [...festChip, ["Recommend", "What do you recommend?"], ["Hair", "Show me haircut options"], ["Upcoming", "What are my upcoming reservations?"]]
        : [...festChip, ["Recommend", "What do you recommend?"], ["Hair", "Show me haircut options"], ["Colour", "Show me hair colour options"]],
    });
  }

  function announceTheme() {
    const v = voice();
    if (ui.lastChatTheme === cache.themeId) return;
    ui.lastChatTheme = cache.themeId;
    if (!chatLog.length) return;
    const you = firstName();
    chatLog.push({
      role: "bot",
      text: joinChat(
        pick("theme", [
          `${v.botWish(you)} The visage just changed.`,
          `${v.toast} I felt it from here.`,
          `Give me a moment — the house has dressed itself again. ${v.botWish(you)}`,
        ]),
        pick("theme2", [v.botLine, v.suggest]),
      ),
      chips: v.shortWish
        ? [[v.shortWish, `Wish me ${v.shortWish}`], ["Hold a chair", "How do I reserve?"], ["Menu", "Show the menu"]]
        : [["Menu", "Show the menu"], ["How to book", "How do I reserve?"]],
    });
  }

  function findServicesByQuery(q) {
    const t = q.toLowerCase();
    const hits = cache.services.filter((s) => {
      const blob = `${s.name} ${s.category} ${s.description}`.toLowerCase();
      return t.includes(s.name.toLowerCase()) || t.includes(s.category.toLowerCase()) || s.name.toLowerCase().split(/\s+/).filter((w) => w.length > 4).some((w) => t.includes(w)) || (t.length > 3 && blob.includes(t));
    });
    if (hits.length) return hits;
    return [];
  }

  function describeService(s) {
    const n = reviewCount(s.id);
    const avg = averageRating(s.id);
    const stars = n ? `${avg.toFixed(1)}★ from ${n}` : "still new in the guest book";
    return pick(`svc-${s.id}`, [
      `${s.name} is ${inr(s.price)} — ${s.category.toLowerCase()}, ${stars}. ${s.description}`,
      `${s.name}: ${s.category.toLowerCase()} suite, ${inr(s.price)}. Guests have it at ${stars}. ${s.description}`,
      `If I were placing you, I would take ${s.name}. ${inr(s.price)}. ${s.description} Rated ${stars}.`,
    ]);
  }

  function intentCategory(t) {
    if (/\b(colou?r|balayage|highlights?|dye|bleach|toner|highlight)\b/.test(t)) return "Color";
    if (/\b(bridal|wedding|bride|aisle|trousseau)\b/.test(t)) return "Bridal";
    if (/\b(makeup|soir[eé]e|lashes|foundation)\b/.test(t)) return "Bridal";
    if (/\b(facial|skin|hydra|glow|gold facial|diamond polish)\b/.test(t)) return "Skin";
    if (/\b(nails?|manicure|pedicure|gel polish)\b/.test(t)) return "Nails";
    if (/\b(spa|massage|ayurveda|shirodhara|abhyanga|steam)\b/.test(t)) return "Spa";
    if (/\b(haircut|hair cut|salon cut|atelier cut|trim|barber|hot towel|gentleman)\b/.test(t)) return "Hair";
    if (/\bhair\b/.test(t)) return "Hair";
    return "";
  }

  function rankedServices(list) {
    return [...(list || [])].sort((a, b) => {
      const na = reviewCount(a.id);
      const nb = reviewCount(b.id);
      const aa = na ? averageRating(a.id) : -1;
      const ab = nb ? averageRating(b.id) : -1;
      if (ab !== aa) return ab - aa;
      if (nb !== na) return nb - na;
      if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }

  function menuLines(list) {
    return list.map((s) => `• ${s.name} — ${inr(s.price)} ${starRowText(s.id)}\n  ${s.description}`).join("\n\n");
  }

  function bookChips(list) {
    return list.slice(0, 6).map((s) => [s.name, `Book ${s.name}`]);
  }

  function categoryAnswer(cat, you, v) {
    const list = rankedServices(cache.services.filter((s) => s.category === cat));
    if (!list.length) {
      return { text: pick("emptyCat", ["That collection is being rewritten.", "The desk has that page open. Ask again in a moment."]) };
    }
    const intros = {
      Hair: you ? `${you}, these are the cuts and hair rituals on the floor.` : "Cuts, as the maison actually sells them:",
      Color: you ? `${you}, colour we mix here — not a chart from a box.` : "Hair colour, as it lives on Pali Hill:",
      Skin: "Skin rituals — gold, pearl, the Tuesday reset:",
      Nails: "Nails, quiet and precise:",
      Spa: "The garden-court suites, if you want the city to stop:",
      Bridal: "Bridal is a closed floor. Mondays exist only for brides:",
    };
    return {
      text: joinChat(pick(`cat-${cat}`, [intros[cat], `If you meant ${cat.toLowerCase()}, start here.`, v.suggest]), menuLines(list)),
      chips: bookChips(list),
      links: [["Atelier", "/services"]],
    };
  }

  function answerChat(raw) {
    const q = String(raw || "").trim();
    const t = q.toLowerCase();
    const user = currentUser();
    const mine = user ? cache.bookings.filter((b) => b.userId === user.id) : [];
    const upcoming = mine.filter(isUpcoming);
    const past = mine.filter(isPastBooking);
    const reviewable = past.filter((b) => canReview(user, b));
    const v = voice();
    const you = firstName(user);
    const named = findServicesByQuery(q);

    if (!q) {
      return {
        text: pick("blank", [
          you ? `${you}, I am listening — a chair, a price, your next hour?` : "Say a ritual, an hour, or a worry. I keep all three.",
          "Tell me what you need. I am quicker than the front desk.",
        ]),
        chips: [["Menu", "Show the menu"], ["My book", "What are my upcoming reservations?"]],
      };
    }

    if (/\b(how are you|how's it going|kaise ho|what's up)\b/.test(t)) {
      return {
        text: pick("mood", [
          you ? `Better now you have looked in, ${you}. The court is calm.` : "The court is calm. A little gold, a little gossip from the chairs. Yourself?",
          v.shortWish ? `${v.shortWish}. I am well — the floor is dressed for it.` : `${hourPhrase()}. I am at the book, which is where I like to be.`,
          "I do not tire. Ask me for a chair and I will prove it.",
        ]),
      };
    }

    if (/\b(diwali|deepavali|holi|christmas|xmas|valentine|new year?|republic|independence|jai hind|women'?s day|wish me|shubh|merry|happy holi)\b/.test(t)
      || (v.shortWish && t.includes(v.shortWish.toLowerCase()))) {
      return {
        text: joinChat(
          pick("fest", [
            v.botWish(you),
            `${v.botWish(you)} I mean it.`,
            you ? `${you}, ${v.shortWish || hourPhrase()} from the whole floor.` : v.botWish(you),
          ]),
          pick("fest2", [v.botLine, v.suggest, "If you want the house to feel it on your hair, say the ritual."]),
        ),
        chips: [["Hold a chair", "How do I reserve?"], ["Menu", "Show the menu"]],
        links: [["Atelier", "/services"]],
      };
    }

    if (/\b(hi|hello|hey|namaste|yo|good (morning|afternoon|evening)|who are you|your name)\b/.test(t)) {
      return {
        text: pick("hello", [
          `${v.botWish(you)} Auréline — I keep the book, the bargains, and the small talk.`,
          you ? `${hourPhrase()}, ${you}. Still here. What may I hold?` : `${hourPhrase()}. Auréline, house muse. The menu is public; the chairs are not.`,
          you ? `${you}. I remember you. ${v.botLine}` : `Namaste. I am Auréline. ${v.botLine}`,
          v.shortWish ? `${v.shortWish}${you ? `, ${you}` : ""}. Shall we find you a chair, or just talk?` : `I am Auréline. Not staff, not a form — the muse of the book.`,
        ]),
        chips: [["Menu", "Show the menu"], ["How to book", "How do I reserve?"]],
      };
    }

    if (/\b(thank|thanks|shukriya|merci|thank you|thx)\b/.test(t)) {
      return {
        text: pick("ty", [
          you ? `Of course, ${you}. The garden court is yours.` : "Of course. The garden court is yours.",
          v.shortWish ? `${v.shortWish}. Come back when the hour is closer.` : "Always. I like being useful.",
          "Go well. I will keep the book tidy.",
          you ? `${you}, it was nothing. Call if the chair worries you.` : "It was nothing. Ask again whenever you like.",
        ]),
      };
    }

    if (/\b(hour|open|timing|when are you|visit|address|where|pali|bandra|valet|park|map|location|find you)\b/.test(t)) {
      const facts = "14 Pali Hill, Bandra West, Mumbai 400050.\nTue–Sun 10:00–20:00. Monday is bridal only.\nGrey gate, brass A, valet at the jackfruit tree.\n+91 22 2648 1900 · hello@maisonaurelia.in";
      return {
        text: joinChat(pick("visit", [
          "Come in this way —",
          you ? `${you}, the house is easy to miss. Look for the brass A.` : "People miss the gate. Look for the brass A.",
          "We do not put a board on the road. This is how you arrive:",
        ]), facts, pick("visit2", [
          "Walk the garden once the keys are with valet.",
          "If the driver is new, tell them Pali Hill, jackfruit, grey gate.",
        ])),
        links: [["Visit", "/contact"]],
      };
    }

    if (/\b(pay|payment|upi|cash|card|gst|offline|price list)\b/.test(t) && !/\b(bargain|offer|discount)\b/.test(t)) {
      return {
        text: pick("pay", [
          "Nothing leaves your card here. After the hour, the desk takes cash, card or UPI. GST sits on top, as it should.",
          "We are old-fashioned about money: you sit, then you settle downstairs. No link, no wallet pop-up.",
          you ? `${you}, keep the phone in the bag. Payment is a conversation at the desk, not a checkout.` : "Prices on the menu are rupees. GST extra. Pay when you are leaving, not before.",
        ]),
      };
    }

    if (/\b(bargain|offer|discount|negotiate|percent|%|courtesy)\b/.test(t)) {
      const table = "₹10k+ → 5%\n₹20k+ → 6%\n₹30k+ → 7%\n₹40k+ → 8%\n₹50k+ → 10%";
      return {
        text: joinChat(pick("bar", [
          "Courtesy, not a market. The cart must be ₹10,000 or more, and a person on the desk has to say yes.",
          you ? `${you}, we do not auto-cut prices. You may offer; we may refuse. That is the house.` : "Bargains are a letter to the desk, never a button.",
          "If the cart is shy of ten thousand, the listed price stands. Above that, this is the floor:",
        ]), table, pick("bar2", [
          "On Reserve, type an offer not below the floor shown. Then wait.",
          "I will not pretend the desk always accepts. They often do not.",
        ])),
        links: user ? [["Open cart", "/book"]] : [["Sign in", "/account"]],
      };
    }

    if (/\b(cancel|cancell)\b/.test(t)) {
      if (!user) {
        return {
          text: pick("can0", [
            "I cannot release a chair I cannot see. Sign in, then Profile — Cancel this hour.",
            "Sign in first. Only you can give a chair back, and only an upcoming one.",
          ]),
          links: [["Sign in", "/account"]],
        };
      }
      if (!upcoming.length) {
        return {
          text: pick("can1", [
            you ? `${you}, there is nothing upcoming to let go. Past visits stay; completed ones may take a notice.` : "No upcoming hour. Nothing to cancel.",
            "Your book is clear of future chairs. If you meant a past visit, those are already lived.",
          ]),
          links: [["Profile", "/profile"]],
        };
      }
      return {
        text: joinChat(pick("can2", [
          "From Profile, press Cancel this hour. Only that chair returns; the rest of a cart stays.",
          you ? `${you}, I can show you what would fall. You still have to confirm it.` : "These are the hours you could release:",
        ]), listHours(upcoming)),
        links: [["Open profile", "/profile"]],
      };
    }

    if (/\b(review|rating|star|guest book|notice)\b/.test(t)) {
      if (!user) {
        return {
          text: pick("rev0", [
            "Anyone may read the guest book. Writing one is for after the desk marks you completed — and only once per ritual.",
            "Stars live on each service. You add yours only after a real visit, marked completed.",
          ]),
          links: [["Notices", "/reviews"], ["Sign in", "/account"]],
        };
      }
      if (reviewable.length) {
        return {
          text: joinChat(pick("rev1", [
            you ? `${you}, these are waiting for your words.` : "A few visits are still silent.",
            "The desk has closed these hours. The guest book has not.",
          ]), reviewable.map((b) => `• ${b.serviceName} — ${formatDate(b.date)}`).join("\n"), "One notice per service. The stars move the moment you publish."),
          links: [["Write a notice", "/profile"]],
        };
      }
      return {
        text: pick("rev2", [
          "A notice opens only when the desk marks that visit completed, and only once. A 4.5 shows four full stars, one half, then the count in brackets.",
          you ? `${you}, I do not see a completed hour without a notice attached. When the desk closes one, Profile will offer a review.` : "No review is due right now. Read others on Notices, or wait for a completed visit.",
        ]),
        links: [["Guest book", "/reviews"], ["Profile", "/profile"]],
      };
    }

    if (/\b(upcoming|reservation|booking|my book|my hour|what('s| is) next|when is my)\b/.test(t)) {
      if (!user) {
        return {
          text: pick("up0", [
            "I would love to read your book. Sign in and I will.",
            "Without a profile I am guessing. Sign in and the hours appear.",
          ]),
          links: [["Sign in", "/account"]],
        };
      }
      if (!upcoming.length) {
        return {
          text: pick("up1", [
            you ? `${you}, the floor does not have you yet. Shall I hold something?` : "Nothing upcoming. The cart is how we start.",
            "Quiet book. Name a ritual — gold, cut, bridal — and I will place it.",
          ]),
          chips: [["Show the menu", "Show the menu"]],
          links: [["Reserve", "/book"]],
        };
      }
      return {
        text: joinChat(pick("up2", [
          you ? `${you}, this is what I am holding.` : "On the book:",
          upcoming.length === 1 ? "Your next hour:" : `You have ${upcoming.length} hours still live:`,
        ]), listHours(upcoming)),
        links: [["Profile", "/profile"]],
      };
    }

    if (/\b(past visit|history|last time|completed)\b/.test(t)) {
      if (!user) return { text: pick("past0", ["Sign in and I will open the old pages.", "Past visits live on the profile. I need you in the book first."]), links: [["Sign in", "/account"]] };
      if (!past.length) {
        return { text: pick("past1", [you ? `${you}, no past visits yet. The first one is the nicest to write.` : "The guest book of you is still blank.", "Nothing completed. When the desk marks an hour, it will sit here."]) };
      }
      return {
        text: joinChat(pick("past2", ["What you have already lived:", "From the book, looking back:"]), past.slice(0, 8).map((b) => `• ${b.serviceName} — ${formatDate(b.date)} · ${b.status}${canReview(user, b) ? " · you may still write a notice" : ""}`).join("\n")),
        links: [["Profile", "/profile"]],
      };
    }

    if (/\b(sign in|log in|login|register|profile|account|password)\b/.test(t)) {
      if (user) {
        return {
          text: pick("acc1", [
            `You are in as ${user.name} (${user.email}). Profile is the quiet room with your hours.`,
            you ? `${you}, I already have you. ${user.phone ? "Mobile on file." : "Add a mobile if the desk should call."}` : `Signed in: ${user.email}.`,
          ]),
          links: [["Profile", "/profile"]],
        };
      }
      return {
        text: pick("acc0", [
          "Name, email, a 10-digit Indian mobile, password of six or more. No confirmation mail — you can book at once.",
          "Open a profile on Sign in. We only use the mobile for the desk, not for chatter.",
        ]),
        links: [["Sign in", "/account"]],
      };
    }

    if (/\b(cart|add to cart|hold a chair|how do i (book|reserve)|reserv)\b/.test(t) && named.length === 0) {
      return {
        text: user
          ? pick("book1", [
            "Atelier → add one or more rituals → Reserve. Grey times are held. If the cart is ₹10,000 or more you may offer a bargain. The desk confirms; you pay when you leave.",
            you ? `${you}, put the rituals in the cart, choose a day, send it. I do not take money here.` : "Walk-ins are not a thing we do. Cart, day, request. Then wait for the desk.",
            "Think of Reserve as a letter, not a lock. Taken slots say held. Pick another, or another day.",
          ])
          : pick("book0", [
            "Sign in, add from Atelier, then pick a day on Reserve. We do not take the street.",
            "Membership first — a profile — then a cart, then a time. I can walk you through each.",
          ]),
        links: user ? [["Atelier", "/services"], ["Cart", "/book"]] : [["Sign in", "/account"], ["Atelier", "/services"]],
      };
    }

    if (/\b(artist|who (cuts|does|holds)|anjali|rohan|meher|staff|floor)\b/.test(t)) {
      const portraits = ARTISTS.map((a) => `• ${a.name} — ${a.role}. ${a.bio}`).join("\n\n");
      return {
        text: joinChat(pick("art", [
          "The floor, as I know them:",
          "You do not pick an artist in the cart; the desk places you. Still, these are the hands:",
          you ? `${you}, if you have a favourite, put the name in the notes.` : "Three names you will hear in the garden court:",
        ]), portraits),
      };
    }

    if (/\b(recommend|recomend|suggestion|suggest|best rated|highest rated|top rated|what should i (get|book|try|do)|what('s| is) good|whats good|popular|favourite|favorite|which one)\b/.test(t)) {
      const cat = intentCategory(t);
      const pool = cat ? cache.services.filter((s) => s.category === cat) : cache.services;
      const ranked = rankedServices(pool);
      const top = ranked[0];
      if (!top) {
        return { text: pick("rec0", ["The menu is being rewritten. I cannot pick from an empty floor."]) };
      }
      const rest = ranked.slice(1, 3);
      const why = reviewCount(top.id)
        ? `Guests have it at ${averageRating(top.id).toFixed(1)}★ from ${reviewCount(top.id)} ${reviewCount(top.id) === 1 ? "notice" : "notices"}.`
        : top.featured
          ? "It is a house signature — the floor keeps a standing chair for it."
          : "Still new in the guest book, but it is what I would take.";
      return {
        text: joinChat(
          pick("rec1", [
            you ? `${you}, if I may pick for you${cat ? ` in ${cat.toLowerCase()}` : ""}:` : cat ? `The strongest ${cat.toLowerCase()} on the floor:` : "If you want one chair, take this one:",
            "I will not give you a brochure. This is the one I would keep:",
          ]),
          describeService(top),
          why,
          rest.length ? `If that is not the mood:\n${rest.map((s) => `• ${s.name} — ${inr(s.price)} ${starRowText(s.id)}`).join("\n")}` : "",
        ),
        chips: [["Book it", `Book ${top.name}`], ...bookChips(rest)],
        links: [["Atelier", "/services"]],
      };
    }

    const catAsk = intentCategory(t);
    const genericAsk = named.length !== 1;
    if (catAsk && genericAsk) {
      return categoryAnswer(catAsk, you, v);
    }

    const wantsBook = /\b(book|add|cart|reserve|hold)\b/.test(t);
    if (named.length === 1 && wantsBook) {
      const s = named[0];
      if (!user) {
        sessionStorage.setItem("maison-next", `#/book?service=${encodeURIComponent(s.id)}`);
        return {
          text: pick("add0", [
            `${s.name} is ${inr(s.price)}. Sign in and I will lay it in your cart myself.`,
            `I can hold ${s.name} the moment you have a profile. ${inr(s.price)}.`,
          ]),
          links: [["Sign in", "/account"]],
        };
      }
      addToCart(s.id);
      return {
        text: pick("add1", [
          `${s.name} is in your cart at ${inr(s.price)}. Open Reserve, pick a day, then the hour you want.`,
          you ? `${you}, I have placed ${s.name}. Choose the day and hour before someone else takes the light.` : `Done. ${s.name} is waiting on Reserve.`,
          `Laid down. ${s.name}. The chair is not yours until the desk confirms.`,
        ]),
        links: [["Open cart", "/book"]],
      };
    }
    if (named.length === 1) {
      const s = named[0];
      return {
        text: joinChat(pick("one", [
          you ? `${you}, this is the one I think you meant.` : "This one, I think.",
          "From the living menu:",
        ]), describeService(s)),
        chips: [["Add to cart", `Book ${s.name}`]],
        links: [["Atelier", "/services"]],
      };
    }
    if (named.length > 1 && named.length <= 6) {
      return {
        text: joinChat(pick("many", ["A few things answer to that:", "I will not pick for you. Here are the close matches:"]), named.map(describeService).join("\n\n")),
        links: [["Atelier", "/services"]],
      };
    }

    if (/\b(menu|service|ritual|atelier|what do you (do|offer)|price list|everything)\b/.test(t)) {
      const list = rankedServices(cache.services);
      if (!list.length) return { text: pick("emptyMenu", ["The menu is being rewritten. Ask me in a moment.", "The desk has the page open. Try again shortly."]) };
      return {
        text: joinChat(pick("menu", [
          you ? `${you}, this is the floor today.` : "On the floor now:",
          v.suggest,
          "I will not recite a brochure. These are the living prices:",
        ]), menuLines(list)),
        chips: [["Recommend one", "What do you recommend?"], ["Hair", "Show me haircut options"], ["Colour", "Show me hair colour options"]],
        links: [["Atelier", "/services"]],
      };
    }

    if (/\b(cheap|budget|affordable|lowest price|inexpensive)\b/.test(t)) {
      const cheap = [...cache.services].sort((a, b) => a.price - b.price).slice(0, 3);
      if (!cheap.length) return { text: "The menu is being rewritten." };
      return {
        text: joinChat(pick("cheap", [
          "The maison is not a market stall, but these are the gentlest prices on the floor:",
          you ? `${you}, if you want to start quietly:` : "Start here if the cart should stay modest:",
        ]), menuLines(cheap)),
        chips: bookChips(cheap),
        links: [["Atelier", "/services"]],
      };
    }

    if (/\b(slot|available|free time|11:00|today)\b/.test(t)) {
      return {
        text: pick("slot", [
          "Choose a day, then the hour you want to arrive. Colour tells you if an hour is filling; we do not publish a count.",
          you ? `${you}, Reserve is a day, then an hour. If only a chair or two remain, we will say so.` : "Sign in, choose a day on Reserve, then an hour.",
        ]),
        links: user ? [["Reserve", "/book"]] : [["Sign in", "/account"]],
      };
    }

    if (/\b(admin|desk|staff entrance)\b/.test(t)) {
      return {
        text: pick("desk", [
          "The desk is for the floor, not the guest book. You want Profile. Staff use the house email at the staff entrance.",
          "I will not open the desk for you. If you work here, you already know the door.",
        ]),
      };
    }

    if (user) {
      return {
        text: pick("fb1", [
          you ? `${you}, I can read your book, add a ritual, talk bargains, hours, payment, cancellations, notices. Try a service name, or “what is next”.` : "Say “upcoming”, a ritual, or “how do I reserve”. I am not a search box, but I am close.",
          `I did not quite catch that. ${v.suggest}`,
          "Try me with something the house knows — a colour, a date, a worry about the cart.",
        ]),
          chips: [["Recommend", "What do you recommend?"], ["Haircut", "Show me haircut options"], ["Menu", "Show the menu"]],
      };
    }
    return {
      text: pick("fb0", [
        "Ask for the menu, a price, hours, how to sign in, or how a reservation works. After a profile I can also read your hours.",
        "I am better with specifics: “balayage”, “valet”, “bargain”, “sign in”.",
        v.shortWish ? `${v.shortWish}. Tell me whether you want a chair or only directions.` : "Give me a little more and I will stop guessing.",
      ]),
      chips: [["Menu", "Show the menu"], ["Hours", "What are your hours and address?"], ["Sign in", "How do I sign in?"]],
    };
  }

  function starRowText(serviceId) {
    const n = reviewCount(serviceId);
    if (!n) return "· new";
    return `· ${averageRating(serviceId).toFixed(1)}★ (${n})`;
  }

  async function sendChat(raw) {
    const q = String(raw || "").trim();
    if (!q || ui.chatTyping) return;
    ui.chatOpen = true;
    chatLog.push({ role: "user", text: q });
    ui.chatTyping = true;
    paintChat();
    await new Promise((r) => setTimeout(r, 280 + Math.floor(Math.random() * 420) + Math.min(700, q.length * 8)));
    const reply = answerChat(q);
    ui.chatTyping = false;
    chatLog.push({ role: "bot", text: reply.text, chips: reply.chips, links: reply.links });
    paintChat();
  }

  async function start() {
    if (!configured()) {
      render();
      return;
    }
    if (!window.supabase) {
      document.getElementById("app").innerHTML = `<section class="section wrap"><h2>Could not load Supabase.</h2><p class="lede">Check your connection and refresh.</p></section>`;
      return;
    }
    const cfg = window.MAISON_CONFIG;
    sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    if (!location.hash) location.hash = "/";
    await bootData();
  }

  start();
})();

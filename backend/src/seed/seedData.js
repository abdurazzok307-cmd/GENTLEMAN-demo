/**
 * Static demo catalog for GENTLEMAN. Everything here is DEMO DATA.
 * Prices are in Uzbek so'm (UZS).
 */

const COLORS = {
  qora: { name: 'Qora', hex: '#1F1F1F' },
  oq: { name: 'Oq', hex: '#F2F2EE' },
  tkok: { name: "To'q ko'k", hex: '#1F2A44' },
  kulrang: { name: 'Kulrang', hex: '#8E9196' },
  bej: { name: 'Bej', hex: '#D9C9A9' },
  xaki: { name: 'Xaki', hex: '#6A6B45' },
  jigarrang: { name: 'Jigarrang', hex: '#6B4A30' },
  kok: { name: "Ko'k", hex: '#3F628F' },
  bordo: { name: 'Bordo', hex: '#6E1F2C' },
  yashil: { name: "To'q yashil", hex: '#2F4F3B' },
  havorang: { name: 'Havorang', hex: '#A9C4DE' },
  grafit: { name: 'Grafit', hex: '#3B3E44' },
  qum: { name: 'Qum rang', hex: '#C8A97E' },
  indigo: { name: 'Indigo', hex: '#2B3A5C' },
};

const SIZES = {
  top: ['S', 'M', 'L', 'XL', 'XXL'],
  bottom: ['30', '32', '34', '36', '38'],
  shoes: ['40', '41', '42', '43', '44', '45'],
  belt: ['105 sm', '115 sm', '125 sm'],
  one: ['Standart'],
};

const CATEGORIES = [
  { slug: 'futbolkalar', name: 'Futbolkalar', art: 'tshirt' },
  { slug: 'koylaklar', name: "Ko'ylaklar", art: 'shirt' },
  { slug: 'jinsilar', name: 'Jinsilar', art: 'jeans' },
  { slug: 'shimlar', name: 'Shimlar', art: 'trousers' },
  { slug: 'kurtkalar', name: 'Kurtkalar', art: 'bomber' },
  { slug: 'sviterlar', name: 'Sviterlar', art: 'sweater' },
  { slug: 'xudilar', name: 'Xudilar', art: 'hoodie' },
  { slug: 'poyabzal', name: 'Poyabzal', art: 'sneaker' },
  { slug: 'aksessuarlar', name: 'Aksessuarlar', art: 'belt' },
];

const CARE = 'Parvarish: 30°C da nozik rejimda yuving, oqartirmang.';

/*
 * pop   — relative popularity (drives demo sales)
 * age   — days since the product was added
 * stock — 'normal' | 'low' | 'out' | 'high' (remaining stock profile)
 */
const p = (cat, art, name, price, oldPrice, colors, sizes, pop, age, description, extra = {}) => ({
  cat,
  art,
  name,
  price,
  oldPrice,
  colors,
  sizes,
  pop,
  age,
  description,
  stock: 'normal',
  featured: false,
  ...extra,
});

const PRODUCTS = [
  // ── Futbolkalar
  p('futbolkalar', 'tshirt', 'Premium paxta futbolka «Essential»', 149000, 0, ['oq', 'qora', 'tkok'], SIZES.top, 10, 140,
    `Har kuni kiyish uchun mo'ljallangan klassik bichimdagi futbolka. Zich va yumshoq paxta matosi yuvilgandan keyin ham shaklini saqlaydi.\n\nTarkibi: 100% paxta, 180 g/m².\n${CARE}`,
    { featured: true, stock: 'high' }),
  p('futbolkalar', 'tshirt-pocket', 'Oversize futbolka «Urban»', 189000, 239000, ['qora', 'kulrang', 'bej'], SIZES.top, 8, 75,
    `Erkin bichimli, tushirilgan yelkali zamonaviy futbolka. Ko'krak qismida ixcham cho'ntak bor.\n\nTarkibi: 95% paxta, 5% elastan.\n${CARE}`),
  p('futbolkalar', 'polo', 'Polo futbolka «Classic Pique»', 249000, 0, ['tkok', 'oq', 'yashil'], SIZES.top, 7, 110,
    `Pike to'qimali klassik polo. Ofis va dam olish uchun birdek mos, yoqasi shaklini yaxshi ushlaydi.\n\nTarkibi: 100% paxta (pike).\n${CARE}`,
    { featured: true }),
  p('futbolkalar', 'tshirt', 'Sport futbolka «Active Dry»', 169000, 199000, ['kok', 'qora', 'kulrang'], SIZES.top, 5, 9,
    `Namlikni tez chiqaruvchi yengil sport futbolkasi. Mashg'ulot va faol dam olish uchun qulay.\n\nTarkibi: 90% poliester, 10% elastan.\n${CARE}`),

  // ── Ko'ylaklar
  p('koylaklar', 'shirt', "Oksford ko'ylak «Oxford Classic»", 329000, 0, ['oq', 'havorang', 'tkok'], SIZES.top, 9, 130,
    `Zich oksford matosidan tikilgan universal ko'ylak. Jinsi bilan ham, klassik shim bilan ham yaxshi ko'rinadi.\n\nTarkibi: 100% paxta (oksford).\n${CARE}`,
    { featured: true, stock: 'high' }),
  p('koylaklar', 'shirt', "Zig'ir ko'ylak «Linen Breeze»", 389000, 459000, ['bej', 'oq', 'xaki'], SIZES.top, 6, 60,
    `Yoz uchun yengil va havo o'tkazuvchi zig'ir ko'ylak. Issiq kunlarda ham tanani salqin saqlaydi.\n\nTarkibi: 70% zig'ir, 30% paxta.\n${CARE}`),
  p('koylaklar', 'shirt', "Klassik ko'ylak «Business Slim»", 299000, 0, ['oq', 'havorang'], SIZES.top, 8, 150,
    `Tor bichimli klassik ko'ylak — ish uchrashuvlari va tantanali tadbirlar uchun. Kam g'ijimlanadi.\n\nTarkibi: 65% paxta, 35% poliester.\n${CARE}`),
  p('koylaklar', 'shirt-denim', "Jinsi ko'ylak «Denim Western»", 419000, 0, ['kok', 'indigo'], SIZES.top, 4, 12,
    `Ikki ko'krak cho'ntakli yumshoq denim ko'ylak. Futbolka ustidan yengil kurtka sifatida ham kiyiladi.\n\nTarkibi: 100% paxta (denim).\n${CARE}`),

  // ── Jinsilar
  p('jinsilar', 'jeans', 'Slim fit jinsi «Indigo 501»', 449000, 0, ['indigo', 'kok', 'qora'], SIZES.bottom, 9, 120,
    `Tor bichimli klassik jinsi. Elastik denim harakatni cheklamaydi va tanaga yaxshi o'tiradi.\n\nTarkibi: 98% paxta, 2% elastan.\n${CARE}`,
    { featured: true, stock: 'high' }),
  p('jinsilar', 'jeans', "To'g'ri bichimli jinsi «Regular Straight»", 399000, 479000, ['kok', 'tkok'], SIZES.bottom, 7, 95,
    `To'g'ri bichimli, o'rta bel jinsi — har qanday qomat uchun qulay tanlov.\n\nTarkibi: 100% paxta.\n${CARE}`),
  p('jinsilar', 'jeans', 'Qora jinsi «Black Stretch»', 469000, 0, ['qora', 'grafit'], SIZES.bottom, 6, 80,
    `Rangi tez o'chmaydigan to'q rangli elastik jinsi. Kundalik va kechki obrazlar uchun.\n\nTarkibi: 92% paxta, 6% poliester, 2% elastan.\n${CARE}`),
  p('jinsilar', 'jeans', 'Keng bichimli jinsi «Relaxed Fit»', 429000, 529000, ['havorang', 'kok'], SIZES.bottom, 3, 40,
    `Erkin, keng bichimli jinsi — qulaylikni birinchi o'ringa qo'yadiganlar uchun.\n\nTarkibi: 100% paxta.\n${CARE}`,
    { stock: 'low' }),

  // ── Shimlar
  p('shimlar', 'trousers', 'Klassik shim «Office Tailored»', 379000, 0, ['grafit', 'tkok', 'qora'], SIZES.bottom, 7, 135,
    `Dazmol chizig'i bilan tikilgan klassik shim. Ofis kiyimi uchun ishonchli asos.\n\nTarkibi: 70% poliester, 28% viskoza, 2% elastan.\n${CARE}`),
  p('shimlar', 'trousers', 'Chinos shim «Smart Casual»', 349000, 419000, ['bej', 'xaki', 'tkok'], SIZES.bottom, 8, 100,
    `Yumshoq paxta matosidan tikilgan chinos. Ko'ylak va futbolka bilan birdek yaxshi uyg'unlashadi.\n\nTarkibi: 97% paxta, 3% elastan.\n${CARE}`,
    { featured: true }),
  p('shimlar', 'trousers', "Zig'ir shim «Summer Linen»", 329000, 0, ['bej', 'kulrang'], SIZES.bottom, 3, 55,
    `Yozgi yengil zig'ir shim. Beli rezinkali, issiq havoda juda qulay.\n\nTarkibi: 55% zig'ir, 45% paxta.\n${CARE}`),
  p('shimlar', 'cargo', 'Kargo shim «Field Cargo»', 399000, 0, ['xaki', 'qora'], SIZES.bottom, 5, 6,
    `Yon cho'ntakli mustahkam kargo shim. Sayohat va shahar uchun amaliy tanlov.\n\nTarkibi: 100% paxta (ripstop).\n${CARE}`),

  // ── Kurtkalar
  p('kurtkalar', 'bomber', 'Bomber kurtka «Pilot»', 899000, 1090000, ['qora', 'xaki', 'tkok'], SIZES.top, 6, 90,
    `Rezinka yoqali va manjetli klassik bomber. Bahor va kuz uchun yengil astarli.\n\nTarkibi: 100% poliester, astar — poliester.\nParvarish: nozik rejimda yuving yoki kimyoviy tozalang.`,
    { featured: true }),
  p('kurtkalar', 'jacket-denim', 'Jinsi kurtka «Trucker»', 749000, 0, ['kok', 'qora'], SIZES.top, 5, 70,
    `Metall tugmali klassik jinsi kurtka. Yillar davomida modadan chiqmaydigan model.\n\nTarkibi: 100% paxta (denim).\n${CARE}`),
  p('kurtkalar', 'jacket-leather', 'Charm kurtka «Rider»', 1490000, 0, ['qora', 'jigarrang'], SIZES.top, 3, 125,
    `Tabiiy charmdan tikilgan mustahkam kurtka. Vaqt o'tgan sari yanada chiroyli ko'rinish oladi.\n\nTarkibi: tabiiy charm, astar — viskoza.\nParvarish: faqat kimyoviy tozalash.`,
    { stock: 'low' }),
  p('kurtkalar', 'jacket', 'Vetrovka «City Wind»', 599000, 699000, ['tkok', 'kulrang', 'yashil'], SIZES.top, 4, 11,
    `Shamol va yengil yomg'irdan himoya qiluvchi yupqa kurtka. Buklaganda kam joy egallaydi.\n\nTarkibi: 100% neylon, suv qaytaruvchi qoplama.\n${CARE}`),

  // ── Sviterlar
  p('sviterlar', 'sweater', 'Jun sviter «Merino Crew»', 459000, 0, ['kulrang', 'tkok', 'bordo'], SIZES.top, 6, 105,
    `Mayin merinos junidan to'qilgan sviter. Issiq tutadi, lekin og'ir emas.\n\nTarkibi: 50% merinos juni, 50% akril.\nParvarish: qo'lda, sovuq suvda yuving.`,
    { featured: true }),
  p('sviterlar', 'sweater', 'Trikotaj jemper «Soft Knit»', 349000, 429000, ['bej', 'grafit', 'yashil'], SIZES.top, 5, 85,
    `Yupqa va yumshoq trikotaj jemper. Ko'ylak ustidan kiyish uchun qulay.\n\nTarkibi: 60% paxta, 40% akril.\n${CARE}`),
  p('sviterlar', 'sweater', 'Paxta svitshot «Everyday»', 299000, 0, ['kulrang', 'qora', 'tkok'], SIZES.top, 7, 65,
    `Ichki tomoni tukli yumshoq svitshot. Har kunlik qulay kiyim.\n\nTarkibi: 80% paxta, 20% poliester.\n${CARE}`),
  p('sviterlar', 'sweater-knit', "To'qilgan sviter «Nordic»", 529000, 649000, ['oq', 'bordo'], SIZES.top, 2, 145,
    `Qalin to'qimali qishki sviter. Sovuq kunlar uchun ishonchli tanlov.\n\nTarkibi: 40% jun, 60% akril.\nParvarish: qo'lda, sovuq suvda yuving.`,
    { stock: 'out' }),

  // ── Xudilar
  p('xudilar', 'hoodie', 'Xudi «Street Basic»', 369000, 0, ['qora', 'kulrang', 'tkok'], SIZES.top, 9, 115,
    `Kenguru cho'ntakli va kapyushonli klassik xudi. Zich mato, qulay bichim.\n\nTarkibi: 80% paxta, 20% poliester, 320 g/m².\n${CARE}`,
    { featured: true, stock: 'high' }),
  p('xudilar', 'hoodie', 'Oversize xudi «Comfort Fleece»', 429000, 499000, ['bej', 'yashil', 'grafit'], SIZES.top, 7, 50,
    `Ichki qismi flisli keng bichimli xudi. Salqin oqshomlar uchun juda issiq va yumshoq.\n\nTarkibi: 70% paxta, 30% poliester.\n${CARE}`),
  p('xudilar', 'hoodie', 'Sport xudi «Training Pro»', 399000, 0, ['qora', 'kok'], SIZES.top, 4, 8,
    `Mashg'ulotlar uchun yengil, tez quriydigan xudi.\n\nTarkibi: 88% poliester, 12% elastan.\n${CARE}`),
  p('xudilar', 'hoodie', 'Premium xudi «Heavyweight»', 499000, 0, ['qum', 'qora'], SIZES.top, 3, 35,
    `Og'ir vaznli premium paxtadan tikilgan xudi. Shaklini uzoq saqlaydi.\n\nTarkibi: 100% paxta, 420 g/m².\n${CARE}`,
    { stock: 'low' }),

  // ── Poyabzal
  p('poyabzal', 'sneaker', 'Oq krossovka «Court Classic»', 649000, 0, ['oq', 'qora'], SIZES.shoes, 9, 100,
    `Minimalistik dizayndagi charm krossovka. Jinsi, chinos va hatto klassik shim bilan ham kiyiladi.\n\nUsti: tabiiy charm. Tagligi: rezina.\nParvarish: nam latta bilan arting.`,
    { featured: true }),
  p('poyabzal', 'sneaker-dark', 'Yugurish krossovkasi «Runner Lite»', 729000, 890000, ['qora', 'kulrang', 'tkok'], SIZES.shoes, 6, 45,
    `Yengil va amortizatsiyali taglikka ega yugurish krossovkasi. Usti havo o'tkazuvchi to'r matodan.\n\nUsti: tekstil. Tagligi: EVA.\nParvarish: qo'lda tozalang.`),
  p('poyabzal', 'shoe', 'Charm tufli «Derby Oxford»', 990000, 0, ['qora', 'jigarrang'], SIZES.shoes, 4, 130,
    `Qo'lda ishlov berilgan klassik charm tufli. Kostyum va klassik shim uchun.\n\nUsti va astari: tabiiy charm.\nParvarish: poyabzal kremi bilan parvarishlang.`),
  p('poyabzal', 'boot', 'Chelsi botinka «Chelsea»', 1190000, 1390000, ['jigarrang', 'qora'], SIZES.shoes, 3, 88,
    `Yon tomoni rezinkali klassik chelsi botinka. Kuz-qish mavsumi uchun.\n\nUsti: tabiiy charm. Tagligi: rezina.\nParvarish: maxsus cho'tka va sprey ishlating.`,
    { stock: 'low' }),

  // ── Aksessuarlar
  p('aksessuarlar', 'belt', 'Charm kamar «Heritage»', 199000, 0, ['qora', 'jigarrang'], SIZES.belt, 7, 120,
    `Tabiiy charmdan tayyorlangan klassik kamar, metall to'qali. Eni 3,5 sm.\n\nTarkibi: 100% tabiiy charm.`),
  p('aksessuarlar', 'cap', 'Beysbolka «Signature Cap»', 129000, 159000, ['qora', 'tkok', 'bej'], SIZES.one, 6, 30,
    `Paxta matoli klassik beysbolka. Orqa tomonida o'lchamni sozlash tasmasi bor.\n\nTarkibi: 100% paxta.`),
  p('aksessuarlar', 'wallet', 'Charm hamyon «Slim Wallet»', 249000, 0, ['jigarrang', 'qora'], SIZES.one, 5, 98,
    `Ixcham charm hamyon: 6 ta karta bo'limi va pul uchun bo'lim. Cho'ntakda kam joy egallaydi.\n\nTarkibi: 100% tabiiy charm.`,
    { featured: true }),
  p('aksessuarlar', 'tie', 'Ipak galstuk «Royal Stripe»', 179000, 0, ['tkok', 'bordo', 'grafit'], SIZES.one, 2, 150,
    `Diagonal chiziqli klassik galstuk. Tantanali va ish uchrashuvlari uchun.\n\nTarkibi: 100% ipak. Eni 7 sm.`),
];

const BANNERS = [
  { title: 'Kuzgi kolleksiya', subtitle: 'Yangi kurtka va sviterlar allaqachon sotuvda', cta: "Ko'rish", link: '/catalog?sort=newest', theme: 'dark', art: 'bomber', color: 'xaki' },
  { title: '−20% gacha chegirma', subtitle: 'Tanlangan jinsi va poyabzallarga maxsus narxlar', cta: 'Chegirmalar', link: '/catalog?discount=1', theme: 'gold', art: 'jeans', color: 'indigo' },
  { title: 'Bazaviy garderob', subtitle: "Har kuni uchun futbolka va ko'ylaklar", cta: 'Tanlash', link: '/catalog?category=futbolkalar', theme: 'light', art: 'polo', color: 'tkok' },
];

const FIRST_NAMES = [
  'Azizbek', 'Jasur', 'Sardor', 'Bekzod', 'Otabek', 'Dilshod', 'Sherzod', 'Farrux', 'Ulugbek', 'Javohir', 'Shoxrux', 'Bobur',
  'Akmal', 'Rustam', 'Timur', 'Nodir', 'Sanjar', 'Islom', 'Abdulloh', 'Doston', 'Elyor', 'Jahongir', 'Kamron', 'Mirzo',
];
const LAST_NAMES = [
  'Karimov', 'Rahimov', 'Tursunov', 'Yusupov', 'Aliyev', 'Saidov', 'Ismoilov', 'Nazarov', 'Xolmatov', 'Qodirov', 'Abdullayev',
  'Mirzayev', "Yo'ldoshev", 'Ergashev', 'Hamidov', 'Sultonov', 'Usmonov', 'Normatov', 'Olimov', 'Salimov',
];
const ADDRESSES = [
  'Toshkent sh., Chilonzor tumani, 9-mavze, 14-uy', 'Toshkent sh., Yunusobod tumani, 4-mavze, 27-uy', "Toshkent sh., Mirzo Ulug'bek tumani, Buyuk Ipak yo'li ko'chasi, 105",
  "Toshkent sh., Yakkasaroy tumani, Shota Rustaveli ko'chasi, 41", 'Toshkent sh., Sergeli tumani, 7-mavze, 3-uy', 'Toshkent sh., Olmazor tumani, Qoraqamish 2/4, 18-uy',
  "Samarqand sh., Registon ko'chasi, 22", "Samarqand sh., Mirzo Ulug'bek ko'chasi, 67", "Buxoro sh., Mustaqillik ko'chasi, 12", "Andijon sh., Bobur shoh ko'chasi, 35",
  "Namangan sh., Uychi ko'chasi, 8", "Farg'ona sh., Al-Farg'oniy ko'chasi, 51", "Qarshi sh., Mustaqillik shoh ko'chasi, 19", "Nukus sh., Dosnazarov ko'chasi, 44",
  "Toshkent vil., Chirchiq sh., Navoiy ko'chasi, 6", "Jizzax sh., Sharof Rashidov ko'chasi, 73",
];
const CANCEL_REASONS = [
  'Mijoz buyurtmani bekor qildi', "Mijoz bilan bog'lanib bo'lmadi", "Manzil noto'g'ri ko'rsatilgan", "Mijoz boshqa o'lcham tanlamoqchi", 'Takroriy buyurtma',
];
const NOTES = ['', '', '', '', 'Kechki payt yetkazib bering', "Yetkazishdan oldin qo'ng'iroq qiling", "Domofon ishlamaydi, qo'ng'iroq qiling", "Sovg'a uchun, chiroyli o'rab bering"];

// Demo review texts by rating.
const REVIEWS = {
  5: [
    'Sifati juda yaxshi, rasmdagidek ekan. Tavsiya qilaman!',
    "O'lchami aniq mos keldi, matosi yoqimli.",
    "Tez yetkazib berishdi, mahsulot zo'r. Rahmat!",
    "Ikkinchi marta buyurtma beryapman, har doimgidek a'lo.",
    'Narxiga arziydi. Tikilishi puxta, iplari chiqmagan.',
    "Sovg'a uchun olgandim, juda yoqdi.",
  ],
  4: [
    "Yaxshi mahsulot, lekin rangi rasmdagidan biroz to'qroq.",
    "Sifati yaxshi. O'lchami biroz kattaroq keldi.",
    'Umuman olganda mamnunman, yetkazib berish bir kun kechikdi.',
    'Matosi yaxshi, yuvgandan keyin ham shakli saqlandi.',
  ],
  3: ["O'rtacha. Kutganimdan biroz yupqaroq ekan.", "Yomon emas, lekin o'lcham jadvaliga qarab oling."],
  2: ["O'lchami mos kelmadi, almashtirishga to'g'ri keldi."],
};

const STORE = {
  storeName: 'GENTLEMAN',
  tagline: "Erkaklar kiyimlari do'koni",
  phone: '+998 71 200 00 00',
  address: "Toshkent sh., Amir Temur shoh ko'chasi, 15",
  workingHours: 'Har kuni 10:00 – 21:00',
  deliveryInfo: "Toshkent bo'ylab 1 kun ichida, viloyatlarga 2–3 kun ichida yetkazib beramiz. To'lov — buyurtmani olganda.",
  socials: { telegram: 'https://t.me/', instagram: 'https://instagram.com/', facebook: '' },
  lowStockThreshold: 15,
};

module.exports = { COLORS, CATEGORIES, PRODUCTS, BANNERS, FIRST_NAMES, LAST_NAMES, ADDRESSES, CANCEL_REASONS, NOTES, REVIEWS, STORE };

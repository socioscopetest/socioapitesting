export type DigestQuery = {
  id: string;
  category: string;
  subtopic: string;
  expression: string;
  rationale: string;
};

export const digestCategories = [
  'Politik Nasional',
  'Hukum & Regulasi',
  'Ekonomi Nasional',
  'Investasi & Korporasi',
  'Energi & Komoditas',
  'Sosial',
  'Internasional',
] as const;

export const digestQueryRegistry: DigestQuery[] = [
  {id:'POL-01',category:'Politik Nasional',subtopic:'MPR & Lembaga Politik',expression:'MPR, "Majelis Permusyawaratan Rakyat"',rationale:'Nama lembaga dan nama lengkapnya.'},
  {id:'POL-02',category:'Politik Nasional',subtopic:'Pimpinan Fraksi & Kelompok DPD',expression:'"Pimpinan Fraksi", "Kelompok DPD"',rationale:'Dua istilah kelembagaan yang berkaitan.'},
  {id:'POL-03',category:'Politik Nasional',subtopic:'Kepemimpinan Nasional',expression:'presiden, "bakal calon wapres"',rationale:'Istilah kepemimpinan dan proses pencalonan.'},
  {id:'POL-04',category:'Politik Nasional',subtopic:'Verifikasi Administrasi & Faktual',expression:'"verifikasi administrasi", "verifikasi faktual"',rationale:'Dua bentuk verifikasi; perlu pemeriksaan konteks lembaga.'},
  {id:'POL-05',category:'Politik Nasional',subtopic:'Status Persyaratan & Kelayakan',expression:'"Memenuhi Syarat", "Belum Memenuhi Syarat", "Tidak Memenuhi Syarat"',rationale:'Status hasil verifikasi yang disebut dalam master.'},
  {id:'POL-06',category:'Politik Nasional',subtopic:'Konstitusi & Suksesi Kepemimpinan',expression:'"Pasal 8 ayat (2) UUD 1945"',rationale:'Rujukan konstitusi spesifik.'},
  {id:'POL-07',category:'Politik Nasional',subtopic:'Integritas & Pelaporan Pejabat',expression:'LHKPN, "Laporan Harta Kekayaan Penyelenggara Negara"',rationale:'Singkatan dan kepanjangannya.'},
  {id:'POL-08',category:'Politik Nasional',subtopic:'Agenda & Rapat Kenegaraan',expression:'"Rapat Gabungan Pimpinan MPR"',rationale:'Nama agenda rapat spesifik.'},

  {id:'HKM-01',category:'Hukum & Regulasi',subtopic:'OJK & Reformasi Pengawasan Pasar Modal',expression:'OJK ("pengawasan transaksi", "penegakan hukum")',rationale:'OJK dipasangkan dengan konteks pengawasan.'},
  {id:'HKM-02',category:'Hukum & Regulasi',subtopic:'Pemulihan Kepercayaan Investor',expression:'"pemulihan kepercayaan investor"',rationale:'Frasa isu spesifik.'},
  {id:'HKM-03',category:'Hukum & Regulasi',subtopic:'Transparansi & Konsentrasi Kepemilikan Saham',expression:'("konsentrasi kepemilikan saham", "keterbukaan informasi")',rationale:'Dua isu transparansi kepemilikan.'},
  {id:'HKM-04',category:'Hukum & Regulasi',subtopic:'Komite Khusus & Investor Advisory Group',expression:'"komite khusus", "Investor Advisory Group"',rationale:'Nama kelompok dan komite; relevansi diperiksa manual.'},
  {id:'HKM-05',category:'Hukum & Regulasi',subtopic:'Reformasi Regulasi Pasar Modal Internasional',expression:'("World Bank", AFC, ASIFMA) ("pasar modal", reformasi)',rationale:'Nama lembaga wajib disertai konteks pasar modal.'},
  {id:'HKM-06',category:'Hukum & Regulasi',subtopic:'Revisi UU P2SK',expression:'"UU P2SK", "revisi UU P2SK"',rationale:'Undang-undang dan revisinya.'},
  {id:'HKM-07',category:'Hukum & Regulasi',subtopic:'Sanksi & Ketentuan Pidana',expression:'sanksi, "pidana kurungan badan"',rationale:'Istilah sanksi dan pidana.'},
  {id:'HKM-08',category:'Hukum & Regulasi',subtopic:'Status Hukum & Proses Perkara',expression:'saksi, tersangka, terdakwa, terpidana, terlapor',rationale:'Status proses hukum; noise potensial tinggi.'},
  {id:'HKM-09',category:'Hukum & Regulasi',subtopic:'Pencegahan Bepergian',expression:'"pencegahan bepergian"',rationale:'Frasa tindakan hukum spesifik.'},
  {id:'HKM-10',category:'Hukum & Regulasi',subtopic:'Legislasi & Regulasi Pemerintah',expression:'"undang-undang", "peraturan pemerintah", RUU, "Mahkamah Konstitusi", "Mahkamah Agung"',rationale:'Istilah legislasi umum; kemungkinan perlu dipecah setelah uji.'},

  {id:'EKO-01',category:'Ekonomi Nasional',subtopic:'Pasar Modal & IHSG',expression:'IHSG, "Indeks Harga Saham Gabungan"',rationale:'Singkatan dan kepanjangan indeks.'},
  {id:'EKO-02',category:'Ekonomi Nasional',subtopic:'Aliran Dana Asing',expression:'("net buy", "net sell") saham',rationale:'Aliran dana dipasangkan dengan konteks saham.'},
  {id:'EKO-03',category:'Ekonomi Nasional',subtopic:'Nilai Tukar Rupiah',expression:'Rupiah, "nilai tukar Rupiah"',rationale:'Nama mata uang dan frasa nilai tukar.'},
  {id:'EKO-04',category:'Ekonomi Nasional',subtopic:'Indeks Dolar AS',expression:'"indeks dolar", DXY',rationale:'Nama indeks dan kode pasarnya.'},
  {id:'EKO-05',category:'Ekonomi Nasional',subtopic:'Imbal Hasil SBN',expression:'(SBN, "Surat Berharga Negara") ("imbal hasil", yield)',rationale:'Instrumen harus muncul bersama konteks imbal hasil.'},
  {id:'EKO-06',category:'Ekonomi Nasional',subtopic:'Kebijakan Suku Bunga The Fed',expression:'("The Fed", "Federal Reserve") ("suku bunga", "kebijakan moneter")',rationale:'Lembaga dan konteks kebijakan moneter.'},
  {id:'EKO-07',category:'Ekonomi Nasional',subtopic:'Inflasi PCE',expression:'"inflasi PCE", "Personal Consumption Expenditures"',rationale:'Nama indikator dan kepanjangannya.'},
  {id:'EKO-08',category:'Ekonomi Nasional',subtopic:'Harga Minyak Brent & WTI',expression:'(Brent, WTI) ("harga minyak", "minyak mentah")',rationale:'Benchmark minyak dengan konteks harga.'},
  {id:'EKO-09',category:'Ekonomi Nasional',subtopic:'IEU-CEPA & Perdagangan',expression:'IEU-CEPA, "Indonesia European Union Comprehensive Economic Partnership Agreement"',rationale:'Nama perjanjian dan kepanjangannya.'},
  {id:'EKO-10',category:'Ekonomi Nasional',subtopic:'Bea Masuk & Tarif Perdagangan',expression:'"bea masuk", "pembebasan tarif", "pos tarif"',rationale:'Istilah kebijakan tarif.'},
  {id:'EKO-11',category:'Ekonomi Nasional',subtopic:'Komoditas Pertanian Sensitif',expression:'"komoditas pertanian sensitif"',rationale:'Frasa khusus; cakupan perlu ditinjau jika hasil kosong.'},
  {id:'EKO-12',category:'Ekonomi Nasional',subtopic:'Biaya Impor Energi',expression:'"biaya impor energi", "impor energi"',rationale:'Impor energi dan beban biayanya.'},
  {id:'EKO-13',category:'Ekonomi Nasional',subtopic:'Pasar Reguler & di Luar Pasar Reguler',expression:'("pasar reguler", "di luar pasar reguler") saham',rationale:'Jenis pasar dengan konteks transaksi saham.'},

  {id:'INV-01',category:'Investasi & Korporasi',subtopic:'BUMN & Danantara',expression:'BUMN, Danantara',rationale:'Dua entitas utama dalam cakupan.'},
  {id:'INV-02',category:'Investasi & Korporasi',subtopic:'Danantara Investment Management',expression:'"Danantara Investment Management", DIM',rationale:'Nama unit dan singkatan; DIM berpotensi ambigu.'},
  {id:'INV-03',category:'Investasi & Korporasi',subtopic:'Kinerja & Profitabilitas Korporasi',expression:'(ROE, "laba bersih") perusahaan',rationale:'Indikator kinerja dalam konteks perusahaan.'},
  {id:'INV-04',category:'Investasi & Korporasi',subtopic:'Dana Kelolaan & Investasi',expression:'"dana kelolaan" investasi',rationale:'Dana kelolaan dengan konteks investasi.'},
  {id:'INV-05',category:'Investasi & Korporasi',subtopic:'Rencana Kerja & Anggaran',expression:'("rencana kerja dan anggaran", RKA) perusahaan',rationale:'Frasa dan singkatan dengan konteks perusahaan.'},
  {id:'INV-06',category:'Investasi & Korporasi',subtopic:'Insentif Pajak Korporasi',expression:'"insentif pajak" perusahaan',rationale:'Insentif pajak dengan konteks korporasi.'},
  {id:'INV-07',category:'Investasi & Korporasi',subtopic:'Konsolidasi & Restrukturisasi BUMN',expression:'(konsolidasi, restrukturisasi) BUMN',rationale:'Dua tindakan korporasi dengan konteks BUMN.'},
  {id:'INV-08',category:'Investasi & Korporasi',subtopic:'PP Nomor 41 Tahun 2026',expression:'"PP Nomor 41 Tahun 2026"',rationale:'Rujukan regulasi spesifik; verifikasi tanggal dan judul saat editorial.'},
  {id:'INV-09',category:'Investasi & Korporasi',subtopic:'Investasi terhadap PDB',expression:'"rasio investasi terhadap PDB", "investasi terhadap PDB"',rationale:'Rasio investasi dalam konteks makro.'},
  {id:'INV-10',category:'Investasi & Korporasi',subtopic:'Hilirisasi & Industrialisasi',expression:'(hilirisasi, industrialisasi) investasi',rationale:'Hilirisasi dan industrialisasi dengan konteks investasi.'},
  {id:'INV-11',category:'Investasi & Korporasi',subtopic:'Partisipasi Swasta',expression:'"partisipasi swasta" investasi',rationale:'Peran swasta dalam investasi.'},
  {id:'INV-12',category:'Investasi & Korporasi',subtopic:'RUPS & Dividen',expression:'(RUPS, "Rapat Umum Pemegang Saham") dividen',rationale:'RUPS dengan konteks dividen.'},
  {id:'INV-13',category:'Investasi & Korporasi',subtopic:'IPO & Penawaran Saham Perdana',expression:'(IPO, "Initial Public Offering") saham',rationale:'Singkatan dan kepanjangan IPO.'},
  {id:'INV-14',category:'Investasi & Korporasi',subtopic:'MSCI & Klasifikasi Pasar',expression:'MSCI ("emerging market", "standalone market")',rationale:'MSCI dipasangkan dengan klasifikasi pasar.'},
  {id:'INV-15',category:'Investasi & Korporasi',subtopic:'Konsultasi & Evaluasi MSCI',expression:'MSCI (konsultasi, evaluasi, klasifikasi)',rationale:'Kegiatan konsultasi dan evaluasi indeks.'},
  {id:'INV-16',category:'Investasi & Korporasi',subtopic:'Pembenahan Pasar Modal',expression:'"pembenahan pasar modal", "reformasi pasar modal"',rationale:'Dua frasa reformasi pasar modal.'},
  {id:'INV-17',category:'Investasi & Korporasi',subtopic:'Keterbukaan & Kepatuhan Korporasi',expression:'("keterbukaan informasi", kepatuhan) perusahaan',rationale:'Transparansi dan kepatuhan perusahaan.'},

  {id:'ENE-01',category:'Energi & Komoditas',subtopic:'Kendaraan Listrik Nasional',expression:'"kendaraan listrik nasional", "ekosistem kendaraan listrik"',rationale:'Konteks industri kendaraan listrik nasional.'},
  {id:'ENE-02',category:'Energi & Komoditas',subtopic:'Mobil & Motor Listrik',expression:'"mobil listrik", "motor listrik"',rationale:'Dua jenis kendaraan listrik.'},
  {id:'ENE-03',category:'Energi & Komoditas',subtopic:'Konversi Motor BBM',expression:'"konversi motor", "motor berbahan bakar minyak"',rationale:'Konversi kendaraan berbahan bakar minyak.'},
  {id:'ENE-04',category:'Energi & Komoditas',subtopic:'Baterai Nikel Lokal',expression:'"baterai berbasis nikel", "baterai nikel lokal"',rationale:'Teknologi baterai dan rantai pasok lokal.'},
  {id:'ENE-05',category:'Energi & Komoditas',subtopic:'Hilirisasi Mineral',expression:'"hilirisasi mineral"',rationale:'Frasa hilirisasi mineral.'},
  {id:'ENE-06',category:'Energi & Komoditas',subtopic:'Pasokan & Harga Komoditas',expression:'"pasokan komoditas", "harga komoditas"',rationale:'Pasokan dan harga komoditas.'},
  {id:'ENE-07',category:'Energi & Komoditas',subtopic:'BBM & Kebijakan Energi',expression:'BBM, "bahan bakar minyak"',rationale:'Singkatan dan kepanjangan BBM.'},
  {id:'ENE-08',category:'Energi & Komoditas',subtopic:'Subsidi Energi & APBN',expression:'("subsidi energi", "subsidi BBM") APBN',rationale:'Subsidi dikaitkan dengan APBN.'},
  {id:'ENE-09',category:'Energi & Komoditas',subtopic:'Ekosistem Industri Domestik',expression:'"ekosistem industri domestik"',rationale:'Frasa luas; perlu sampel relevansi.'},

  {id:'SOS-01',category:'Sosial',subtopic:'Ketenagakerjaan',expression:'ketenagakerjaan, "tenaga kerja"',rationale:'Istilah bidang dan tenaga kerja.'},
  {id:'SOS-02',category:'Sosial',subtopic:'Lapangan Kerja',expression:'"lapangan kerja", "penciptaan lapangan kerja"',rationale:'Lapangan kerja dan penciptaannya.'},
  {id:'SOS-03',category:'Sosial',subtopic:'ASN & Aparatur Pemerintahan',expression:'ASN, "Aparatur Sipil Negara"',rationale:'Singkatan dan kepanjangannya.'},
  {id:'SOS-04',category:'Sosial',subtopic:'Birokrasi & Reformasi Administrasi',expression:'birokrasi, "reformasi birokrasi"',rationale:'Birokrasi dan reformasinya.'},
  {id:'SOS-05',category:'Sosial',subtopic:'Kesehatan',expression:'kesehatan, "pelayanan kesehatan"',rationale:'Bidang dan layanan kesehatan.'},
  {id:'SOS-06',category:'Sosial',subtopic:'Pendidikan',expression:'pendidikan, "kebijakan pendidikan"',rationale:'Bidang dan kebijakan pendidikan.'},
  {id:'SOS-07',category:'Sosial',subtopic:'Pelayanan Publik',expression:'"pelayanan publik", "layanan publik"',rationale:'Variasi istilah layanan publik.'},

  {id:'INT-01',category:'Internasional',subtopic:'Tata Kelola Eksekutif & CEO',expression:'("corporate governance", "tata kelola perusahaan") CEO',rationale:'Tata kelola dengan konteks pimpinan perusahaan.'},
  {id:'INT-02',category:'Internasional',subtopic:'Pelanggaran Kode Etik Eksekutif',expression:'("pelanggaran kode etik", "executive misconduct") CEO',rationale:'Pelanggaran etik dengan konteks CEO.'},
  {id:'INT-03',category:'Internasional',subtopic:'Pergerakan Saham Global',expression:'"global stocks", "global equity market", "saham global"',rationale:'Istilah pasar saham global.'},
  {id:'INT-04',category:'Internasional',subtopic:'Keamanan Nasional',expression:'"national security", "keamanan nasional"',rationale:'Topik luas; perlu penilaian konteks internasional.'},
  {id:'INT-05',category:'Internasional',subtopic:'Hubungan & Tekanan Politik Luar Negeri',expression:'"foreign policy", "tekanan politik", "tekanan diplomatik"',rationale:'Kebijakan luar negeri dan tekanan diplomatik.'},
  {id:'INT-06',category:'Internasional',subtopic:'Hubungan Bilateral & Perdagangan Strategis',expression:'("bilateral relations", "hubungan bilateral") perdagangan',rationale:'Hubungan bilateral dipasangkan dengan perdagangan.'},
  {id:'INT-07',category:'Internasional',subtopic:'Dinamika Perdagangan Global',expression:'"global trade", "perdagangan global"',rationale:'Istilah perdagangan global.'},
  {id:'INT-08',category:'Internasional',subtopic:'Ekonomi Global',expression:'"global economy", "ekonomi global"',rationale:'Istilah ekonomi global.'},
];

export const getDigestQueries = (category?: string) =>
  category ? digestQueryRegistry.filter((query) => query.category === category) : digestQueryRegistry;

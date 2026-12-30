# ŞOKOPOP — Magazin Yarışması

İki takımın telefonla oynadığı, 80'lerden 2010'lara magazin ve popüler kültür temalı parti oyunu. Büyük ekran (TV/laptop) oda açar; herkes telefonundan karekodla ya da oda koduyla katılır.

## Modlar

**🎤 Bilgi Yarışması** — 766 soruluk, 34 kategorili arşivden her oyunda rastgele sorular (şıklar da karışır).
Soru büyük ekranda, şıklar telefonlarda. Doğru ve hızlı olan çok kazanır:
1000 puana kadar hız puanı, ilk doğruya +100, üst üste doğrulara seri bonusu.
Sonda **takım şampiyonu**, **bireysel podyum** ve özel ödüller (Flaş Muhabir, Manşet Serisi) açıklanır.

**🤐 Magazin Tabu** — Anlatıcı kartı kendi telefonunda görür, rakip takım yasaklı kelimeleri izleyip TABU! basar.

**📰 Manşet Uydur** — Yarım bir manşet çıkar, herkes telefonundan sonunu uydurur, sonra gerçek sahtelerin arasından bulunur. Gerçeği bulan +1000, uydurmasına kanılan kişi başı +500. Takım puanı üye ortalaması.

**🙋 Kaç Kişi Bildi?** — Herkes gizlice Evet/Hayır der ve toplam "Evet" sayısını tahmin eder. Takım tahmini üyelerin ortalamasıdır: tam isabet 3, bir fark 1, daha yakın takıma +1. Kimin ne dediği hiçbir ekranda görünmez.

**📻 Frekans** — Anlatıcı skaladaki gizli noktayı telefonunda görür ve tek bir örnek söyler; takımı ibreyi oraya getirir (4 / 3 / 2 puan). Her takımda en az 2 kişi gerekir.

**📮 O Tarz Mı?** — O Tarz Mı? podcastinden esinlenen (resmi bağı olmayan) mod. Ekrana kurgu bir dinleyici sorusu düşer; herkes bir personayla (Haldun Bey, Ekrem Emmi, Gevgev Hoca… telefondan değiştirilebilir) yaratıcı cevap yazar ya da o derde uyan kilit laflardan birini yapıştırır. En iyi cevap oylanır (oy başı +500), masanın en çok bastığı lafı tutturan +200, günün kelimesini kullanan +100. Oyuncular kendi sorularını anonim gönderebilir. Önce programın bölüm açıklamalarındaki durumlardan yazılan 79 soru gelir (`public/data/otarz-episodes.js`), sonra 92 soruluk yedek havuz; her soruya özel hazır cevaplar vardır; tur ve oyun sonunda kimin neden kazandığı dökümüyle gösterilir; son tur iki kat puanlıdır, finalde en çok oy alan cevaplar gösterilir.

Takımlar adlarını telefonlarından değiştirebilir.

## Nasıl çalışır

Sunucu yok: oyun motoru büyük ekranın tarayıcısında çalışır, telefonlar ona
[PeerJS](https://peerjs.com) (WebRTC) ile doğrudan bağlanır. Bu yüzden site tamamen statiktir
ve Vercel'de ek ayar gerektirmeden çalışır. Telefonların aynı Wi‑Fi'de olması gerekmez.

## Odalar

- Ana sayfadan **Oda aç** ile oda açılır; **Odaya katıl** ile kod girilir. Kod, `/play` sayfasına da yazılabilir.
- Oda, sahibi **Odayı kapat** diyene kadar geçerlidir. Sayfa yenilense, sekme kapanıp açılsa ya da internet gidip gelse de aynı kod ve oyun durumu korunur; telefonlar kendiliğinden geri bağlanır.
- Oda, açıldığı tarayıcıda yaşar: o sekme kapalıyken ya da cihaz uyurken kimse bağlanamaz, açılınca kaldığı yerden devam eder.

## Deneme masası

`npm start` sonrası `/deneme` adresi büyük ekranı ve dört sahte telefonu tek sayfada açar; modları tek başınıza denersiniz.

## Yayınlama (Vercel)

Repoyu Vercel'e bağlamak yeterli — `vercel.json` çıktıyı `public/` klasöründen sunar.

## Yerelde deneme

```bash
npm start
```

Terminalde yazan ağ adresini (ör. `http://192.168.1.20:3000`) büyük ekranda açın;
`localhost` ile açarsanız telefonlar QR'daki adrese ulaşamaz.

## İçerik

- Sorular: `public/data/questions.js` — `{ c: kategori, q: soru, a: [DOĞRU, yanlış, yanlış, yanlış], f: figür, x: açıklama }`
- Tabu kartları: `public/data/tabu-cards.js`
- Manşetler, "kaç kişiyiz" cümleleri, frekans skalaları: `public/data/mode-cards.js`
- Yeni Sezon: `public/data/questions-sezon2.js` `public/data/tabu-cards-sezon2.js` ve yerli dizi seti `public/data/questions-diziler.js`. Lobide yalnızca yeni içerik seçilebilir.
- Figür afişi: `public/img/figurler.webp` (soru ekranlarında ilgili karakter buradan kırpılır)
- Dekor ikonları: `public/img/stickers/` (her açılışta sayfaya rastgele dağılır)

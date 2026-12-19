# Paskutinis Reisas: dabartinis gameplay

Aprašyta pagal kodą, 2026-12-19. Čia surašyta, kas žaidime veikia dabar. Sumanymas ir istorija yra [GAME_DESIGN.md](GAME_DESIGN.md).

## Trumpai

1–4 žaidėjai žiemos naktį (03:17, −28 °C) veda troleibusą 1615 nuo Antakalnio iki Saulėtekio. Pakeliui reikia atkurti srovę dviejose vietose, išgelbėti Oną, sutaisyti gedimą ir nesušalti. Visam reisui duotos 24 minutės (iki 03:41). Laikas eina ir atidarius meniu. Vienas žaidėjas gali atlikti viską.

## Reiso eiga

1. **Įrankiai.** Prie priekinių durų paimti geltoną dėžę [E]. Joje: raktas, įrankiai, dalys, 2 saugikliai, racija, arbata.
2. **Srovė.** Įlipti ir kabinoje įjungti tinklą [P].
3. **Ūsai.** Išlipti, nueiti už troleibuso ir sulygiuoti abu ūsus (po vieną galvosūkį kiekvienam).
4. **Linija.** Žemėlapyje [M] pasirinkti kelią. Keisti galima stovint, maždaug iki 580 m.
5. **Važiuoti.** Sėsti prie vairo [E], uždaryti duris [O], spausti W.
6. **Stotelės.** Sustoti, išlipti, atlikti užduotį pastate, grįžti.
7. **Pabaiga.** Saulėtekyje visi prisijungę žaidėjai turi būti gyvi ir ne toliau kaip 37 m nuo troleibuso. Vienas slėptuvėje spaudžia E.

| Vieta | Atstumas | Kas ten |
|---|---:|---|
| Antakalnis | 0 m | Pradžia, dėžė, depas su atsargomis |
| Žirmūnai | 416 m | Atkurti srovę (1 saugiklis, Vakarų lanke nereikia) |
| Iešmas | 640 m | Važiuoti iki 40 km/h |
| Kalvarijų g. | 960 m | Išgelbėti Oną vaistinėje (būtina) |
| Ledas | 1090–1190 m | Prastesnis sukibimas |
| Iešmas | 1280 m | Važiuoti iki 40 km/h |
| Gedimas | 1408 m | Troleibusas praranda trauką, taisyti kairėje pusėje |
| Šnipiškės | 1536 m | Antras išgelbėjimas (nebūtina) |
| Ledas | 1740–1810 m | Prastesnis sukibimas |
| Žaliasis tiltas | 1920 m | Atkurti srovę (1 saugiklis) |
| Saulėtekis | 2240 m | Evakuacija |

**Kelio pasirinkimas.** Tiesus kelias yra apie 2300 m, Vakarų lankas apie 2380 m. Lanke sutaupomas saugiklis Žirmūnuose.

**Neatkūrus srovės** troleibusas sustoja maždaug 3 m už tos stotelės.

**Gelbstint** troleibusas turi stovėti ne toliau kaip 70 m nuo pastato.

### Pergalė ir pralaimėjimas

Laimima, kai atkurtos abi srovės, išgelbėta Ona ir visa įgula susirinko Saulėtekyje. Antras išgelbėtasis matomas tik rezultate.

Pralaimima, kai:

- visi žaidėjai parkrito (žaidžiant vienam pakanka parkristi kartą);
- bent vienas žaidėjas neatgaivintas per 90 s;
- troleibuso korpusas nukrito iki 0 %;
- baigėsi 24 minutės.

## Valdymas

| Klavišas | Veiksmas |
|---|---|
| WASD, Shift | Eiti, bėgti (bėgti galima tik lauke) |
| Pelė arba rodyklės | Dairytis |
| E | Veiksmas: įlipti, sėsti, atsistoti, paimti, taisyti, gaivinti |
| Q | Išlipti pro artimiausias duris |
| F / I / M | Žibintuvėlis / kuprinė / žemėlapis |
| 1–4 | Galvosūkio skaičiai |
| W / S / A D | Vairuojant: greitis / stabdis / vairas |
| Tarpas | Avarinis stabdis |
| R + W | Atbulinė eiga (iš vietos) |
| P O H L K | Tinklas, durys, šildymas, žibintai, valytuvai |
| N J C | Salono šviesa, stiklo šildymas, signalas |
| V | Vaizdas iš išorės, kai esi viduje |
| T arba Enter / G / B | Žinutės / žyma / balsas |
| Esc arba Tab / F3 | Meniu / našumo rodikliai |

Veikia ir žaidimų pultas: lazdelės, veiksmas, išlipimas, durys ir kamera. Kitoms funkcijoms reikia klaviatūros.

## Troleibusas

### Mygtukai

Aštuoni mygtukai yra prietaisų skydelyje: penki apvalūs dešinėje vairo pusėje, o signalas, salono šviesa ir stiklo šildymas – klavišai kairėje. Vairuotojas ir bet kas, stovintis priekyje, gali nusitaikyti į mygtuką ir spustelėti pele arba naudoti klavišą.

| Mygtukas | Klavišas | Ką daro | Kas gali valdyti |
|---|---|---|---|
| TINKLAS | P | Įjungia srovę, be jos nėra traukos | Vairuotojas arba stovintis priekyje |
| ŽIBINTAI | L | Priekiniai žibintai | Vairuotojas arba stovintis priekyje |
| SALON. | N | Salono šviesa | Vairuotojas arba stovintis priekyje |
| ŠILUMA | H | Šildo saloną | Vairuotojas arba stovintis priekyje |
| VALYT. | K | Nuvalo sniegą nuo stiklo | Vairuotojas arba stovintis priekyje |
| STIKL. | J | Šildo priekinį stiklą, ištirpdo šerkšną | Vairuotojas arba stovintis priekyje |
| SIGN. | C | Trumpas garso signalas, kol baterija neišsekusi | Vairuotojas arba stovintis priekyje |
| DURYS | O | Visos trys durys kartu, tik stovint | Bet kas viduje arba lauke prie durų |

Tinklą galima įjungti tik paėmus dėžę.

### Važiavimas

- Traukai reikia: vairuotojo, srovės, abiejų ūsų, uždarytų durų, pasirinktos linijos ir nesugedusio troleibuso.
- Didžiausias greitis 50 km/h, atbulomis apie 10 km/h. Iki 25 km/h įsibėgėjama per maždaug 9 s.
- Vairavimo pagalba įjungta iš karto. Ją galima išjungti nustatymuose.
- Ledas ir pūga prailgina stabdymą.
- Keleiviai gali vaikščioti salone važiuojant, bet išlipti gali tik sustojus.
- Į kabiną patenkama pro tarpą prie priekinių durų. Šalia vairuotojo telpa visa įgula.
- Salone yra 16 sėdimų vietų. Atsisėdimas jokios naudos neduoda.

### Priekinis stiklas

- **Sniegas** be valytuvų užkloja stiklą maždaug per minutę, per pūgą – per 20 s. Valytuvai nuvalo tik savo lanką, pakraščiai lieka apsnigti.
- **Šerkšnas** auga nuo kraštų. Visas stiklas apšąla maždaug per 3 min, per pūgą greičiau. Kai salone šilčiau nei +10 °C, auga 2,5 karto lėčiau.
- **Stiklo šildymas** pilną šerkšną ištirpdo per maždaug 15 s. Be srovės jis greitai eikvoja bateriją.
- Kai stiklas užsninga arba apšąla, vairuotojas gauna užuominą ekrane.
- Vaizdas iš išorės [V] stiklą apeina.

Pirmą kartą per pamainą pajudėjus visa įgula išgirsta išvykimo garsą (`public/departure.wav`).

### Kas gali sugesti

- **Iešmas greičiau nei 40 km/h:** nukrenta vienas ūsas ir 3 s dingsta srovė.
- **Per didelis nuokrypis nuo laidų** (apie 2,6 m): nukrenta ūsas. Reikia sustoti ir sulygiuoti iš naujo.
- **Kelio kraštas** (apie 4,5 m): troleibusas staiga sustoja, korpusas nukenčia pagal greitį. Iš 36 km/h netenkama apie 16 %.
- **Stovinti mašina ar kita kliūtis:** troleibusas sustoja, korpusas nukenčia taip pat kaip nuo kelio krašto. Dažniausiai nukrenta ir ūsas.
- **Gedimas ties 1408 m** įvyksta visada, vieną kartą. Reikia įrankių ir dalių.
- **Korpusą** iki 100 % sutaiso dalys, panaudotos salone turint įrankius.

### Baterija ir šiluma

- Esant srovei baterija kraunasi. Be srovės ją eikvoja šildymas, stiklo šildymas, žibintai, salono šviesa ir valytuvai.
- Kai be srovės baterija išsenka, visi jie išsijungia.
- Šildant uždarytomis durimis salonas artėja prie +23 °C, atidarytomis – tik prie +2 °C.
- Žaidėjai sušyla, kai salone daugiau nei +3 °C.

## Žaidėjas

- **Temperatūra.** Krinta lauke, pūgoje greičiau. Žemiau 33 °C krinta sveikata. Nuolat būnant lauke parkrintama maždaug po 3,5 min, su striuke po 5,5 min, per pūgą be striukės po 2 min.
- **Pastatai** nuo šalčio apsaugo, bet nesušildo.
- **Sveikata** pati neatsistato.
- **Ištvermė** mažėja bėgant ir suklydus galvosūkyje.
- **Žibintuvėlio** baterijos užtenka maždaug 7 minutėms.
- **Gaivinimas.** Prieiti ir spausti E. Su vaistinėle grįžta 80 sveikatos, be jos 33.

### Kliūtys

Pro pastatus, garažus, sienas, mašinas, medžius, stulpus, tvoras, kioskus, skelbimų stulpus, tilto turėklus ir stotelių suolus pereiti negalima. Žaidėjas slysta palei jų kraštą.

### Daiktai

Kuprinėje telpa 8 daiktai, troleibuso spintelėje 28. Spintelė yra prie vidurinių durų. Joje iš pradžių yra baterija, arbata, vaistinėlė, saugiklis, dalys ir įrankiai.

Kiekvienas daiktas turi savo ikoną. Ji rodoma kuprinėje, spintelėje ir ekrano apačioje dešinėje, kur matosi viskas, ką neši. Ieškant atsargų iš anksto matosi, koks daiktas bus paimtas.

| Daiktas | Poveikis |
|---|---|
| Baterija | Žibintuvėlis iki 100 % |
| Arbata | Kūno temperatūra iki 37 °C |
| Duona | +22 sveikatos, pilna ištvermė |
| Vaistinėlė | +60 sveikatos, pilna ištvermė, geresnis gaivinimas |
| Striukė | Šaltis veikia maždaug 44 % silpniau |
| Saugiklis | Srovei atkurti |
| Įrankiai | Taisyti gedimą (3 kartai) ir korpusą |
| Dalys | Sunaudojamos taisant |
| Racija | 18 s rodo tikslą ir atstumą, nesunaudojama |
| Depo raktas | Kol kas neturi paskirties |

Pastatuose po pagrindinės užduoties dar galima paimti atsargų [E].

### Galvosūkiai

Ekrane rodoma skaičių 1–4 seka, kurią reikia pakartoti. Suklydus pradedama iš naujo.

| Prisijungę žaidėjai | Ūsai | Srovė ir gedimas |
|---|---:|---:|
| 1 | 3 skaičiai | 4 skaičiai |
| 2–3 | 4 skaičiai | 5 skaičiai |
| 4 | 5 skaičiai | 6 skaičiai |

## Nakties įvykiai

Pirmas įvykis būna po 36 s, kiti kas 53–84 s. Jie kartojasi ta pačia tvarka: radijas, pūga, beldimas, signalizacija, žingsniai, pūga, užtemusi gatvė.

Žaidimą keičia tik pūga: ji trunka 41 s, greičiau šaldo ir mažina sukibimą. Kiti įvykiai yra garsas, užrašas arba šviesa.

**Figūra sniege** pasirodo maždaug po 18 s, kai žaidėjas:

- yra lauke ir toliau nei 7 m nuo kitų;
- neįsijungęs žibintuvėlio;
- toli nuo troleibuso (daugiau nei 9 m) arba troleibusas be srovės.

Priartėjusi ji greičiau šaldo. Padeda žibintuvėlis, kitas žaidėjas, pastatas arba troleibusas.

## Žaidimas kartu

- Kambarys iki 4 žmonių, jungiamasi 5 ženklų kodu. Pradeda šeimininkas, kai visi pasiruošę.
- Prasidėjus reisui nauji žaidėjai prisijungti negali. Atsijungę gali grįžti.
- Atsijungusiojo daiktai patenka į spintelę.
- Yra žinutės, žyma (10 s) ir balsas, kuris tolstant tyla (iki 33 m).
- Vieno žaidėjo reisas išsaugomas kas 10 s. Kelių žaidėjų reisas dingsta perkrovus serverį.

## Kas yra, bet beveik nieko nedaro

Šias vietas galima išplėsti arba išimti:

- **Garso signalas.** Girdisi visiems, bet nieko nekeičia.
- **Elektros būklė (ϟ %).** Mažėja ir rodoma vairuotojui, bet važiavimo neveikia.
- **Depo raktas.** Niekur nenaudojamas.
- **Vaistinėlė Saulėtekio slėptuvėje.** Nepaimama, nes ten E visada reiškia evakuaciją.
- **Antras išgelbėtasis.** Neduoda jokios naudos reiso metu.
- **Išgelbėti žmonės.** Tik vaizdas.
- **Gatvės automobiliai.** Niekur nevažiuoja. Jie stovi vietoje, bet į juos galima atsitrenkti.

## Kaip pridėti troleibuso mygtuką

Kabinos mygtukai kuriami kode, todėl Blender modelio keisti nereikia, kol yra laisvų vietų. Naujam įjungiamam ir išjungiamam mygtukui reikia:

1. [shared/vehicle.ts](shared/vehicle.ts): būsenos lauko `newBus()` ir poveikio `vehicleStep()`.
2. [shared/game.ts](shared/game.ts): pavadinimo leidžiamų veiksmų sąraše funkcijoje `action()`.
3. [client/instruments.ts](client/instruments.ts): mygtuko vietos ir užrašo masyve `switches`.
4. [client/play.ts](client/play.ts): nieko, jei laukas yra `true` arba `false`. Mygtukas užsidega pats. Kitokią reikšmę reikia paversti, kaip padaryta su `horn`.
5. [client/main.ts](client/main.ts): klavišo. Laisvi: U, X, Y, Z.
6. [client/text.ts](client/text.ts) ir [client/ui.ts](client/ui.ts): pavadinimo ir pagalbos teksto lietuviškai ir angliškai.
7. [client/audio.ts](client/audio.ts): garso, jei reikia.
8. [tests/simulation.test.ts](tests/simulation.test.ts): testo.

Kairėje laisvas liko vienas klavišas, tolesniems reikėtų naujos vietos ir Blender modelyje. Seni išsaugoti reisai trūkstamus laukus gauna iš `newBus()`.

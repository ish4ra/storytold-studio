# Verified Research Dossier — Video 1
## Operation Trojan Shield / ANOM — "The FBI Built the World's Best Crime Phone"

**Research method & limits.** Facts below were verified through web search against indexed text of official releases (U.S. DOJ / USAO Southern District of California, Europol, Australian Federal Police) and established investigative reporting (Vice/Motherboard, 404 Media, LRT Lithuanian public broadcaster, Reuters/AP syndication). Direct page fetches of justice.gov / europol.europa.eu were blocked by this environment's network policy, so each figure is cross-checked against at least two independent sources where possible. Anything I could **not** confirm is listed at the bottom and was **kept out of the narration**.

---

### 1. Timeline
| When | What | Source |
|---|---|---|
| March 2018 | FBI dismantles **Phantom Secure**, an encrypted-phone company serving criminals; CEO arrested. | DOJ SDCA release (2021) background; Reuters syndication |
| 2018 | A **confidential human source (CHS)** — a former trafficker who had been building a next-gen hardened phone called **ANOM** — offers it to the FBI "in exchange for the possibility of a reduced sentence." | Unsealed FBI affidavit, via Reuters/Vice reporting |
| **October 2018** | First ANOM devices offered by the CHS to **three former Phantom Secure distributors** (test phase, primarily Australia). | Affidavit summary (Wikipedia/Reuters) |
| Test phase | Affidavit: "**100% of ANOM users in the test phase used ANOM to engage in criminal activity**." | Unsealed affidavit, quoted in Reuters coverage |
| Autumn 2019 | U.S. seeks legal assistance from a **third country** to host the interception ("iBot") server; Vilnius Regional Court order dated **3 Oct 2019** allows Lithuanian police to copy the **Šiauliai** server and forward data to the FBI. | LRT (30 Sep 2025), 404 Media, Baltic Times citing 15min.lt / Vilnius court ruling |
| 2019 – 7 Jun 2021 | Copies of ANOM messages delivered to the FBI on a recurring schedule (**Mon / Wed / Fri**, per 404 Media; "2–3 times a week" per 15min.lt). | 404 Media; 15min.lt via LRT |
| **7 June 2021** | Data flow ends; coordinated takedown begins (AFP "Operation Ironside" raids in Australia; Europol "Operation Greenlight"). | Wikipedia summary of court docs; AFP release |
| **8 June 2021** | Public announcement in San Diego (FBI + USAO SDCA), The Hague (Europol) and Canberra (AFP). 17 foreign nationals (ANOM distributors/administrators) indicted in San Diego. | DOJ SDCA release; Europol release; AFP release |
| 1 Nov 2023 | **Hakan Ayik** — the Australian fugitive who unknowingly helped spread ANOM after being handed a device — arrested in Istanbul (Turkey's "Operation Cage"). | Wikipedia (Hakan Ayik), AAP/Canberra Times, SBS |

### 2. How the phone worked (tactical & hardware micro-details)
- **Hardware:** Stock **Google Pixel** smartphones, re-flashed with a custom OS (Vice/Motherboard obtained a unit; reported OS name **ArcaneOS**) and **most normal features turned off**. You could not toggle location services on. (Vice; Engadget; RTE Brainstorm 2025)
- **Calculator disguise:** The messenger sat **behind a working calculator app**. Users typed a basic equation and pressed **"="** to bring up the hidden ANOM login. (RTE Brainstorm 2025 / Schneier summary of Vice's teardown)
- **Layered PINs:** One PIN showed a decoy home screen of popular but non-functional apps; a second PIN opened the secure area with only three apps. The PIN pad **scrambles its digit layout** each time, and a **wipe PIN** existed to erase the device. (RTE / Schneier summaries)
- **Closed network:** ANOM phones only messaged other ANOM phones; devices came via a distributor network, not stores.
- **The backdoor:** A master key built into the encryption meant every message sent was **blind-copied ("BCC'd")** — an extra encrypted copy routed to an **"iBot" server** in a third country, then delivered to the FBI. Law enforcement did **not** have live access to handsets; they read the copies. (Vice / Wikipedia summary of affidavit; Malwarebytes 2022)
- **AFP role:** The AFP "was behind the capability to decrypt and read the messages" but did not build the app. (The New Daily, 9 Jun 2021, citing AFP)
- **Price:** Reported at roughly **AUD $1,700 per six months** in Australia (≈ USD $1,300); other outlets say ~$2,000. *Conflicting → kept out of narration.*

### 3. Verified statistics
| Figure | Value | Source |
|---|---|---|
| ANOM devices in circulation | **12,000+** | DOJ SDCA release; Europol |
| Criminal syndicates using it | **300+** | DOJ; Europol |
| Countries | **100+** | DOJ |
| Messages reviewed / translated by FBI | **27 million+** | DOJ ("reviewed, recorded, and translated"); AP |
| Languages | **45** | AP / Spectrum News syndication of DOJ figures |
| Investigation window of collection | ~**18 months** | AP |
| Countries in June 2021 action days | **16** | Europol release |
| House searches | **700+** | Europol |
| Arrests (worldwide, action days) | **800+** | Europol; NPR |
| Cocaine seized | **8+ tonnes** | Europol |
| Cannabis / resin | 22 tonnes | Europol |
| Synthetic drugs / precursors | 2 t / 6 t | Europol |
| Firearms | **250** | Europol |
| Luxury vehicles | **55** | Europol |
| Cash & crypto | **US $48 million+** | Europol |
| Australia (Ironside) arrests | **224 offenders, 526 charges** | AFP media release |
| Threats to kill acted on (Australia) | **20** (AFP release) / 21 (other outlets) | AFP; Canberra Times |
| Indicted in San Diego | **17** foreign nationals | DOJ SDCA |

### 4. Names & codenames
- **Operation Trojan Shield** — FBI (San Diego Field Office) codename.
- **Operation Ironside** — Australian Federal Police codename.
- **Operation Greenlight** — Europol / EU action-day codename.
- **ANOM** (stylised **AN0M** / ΛNØM) — the device/app brand.
- **"iBot" server** — FBI term for the third-country copy server.
- **AFP Commissioner Reece Kershaw**: "Australia is a much safer country because of the extraordinary outcome under Operation Ironside" (AFP release); said police prevented a **mass shooting** linked to organised crime.

### 5. Visual-accuracy notes (for keyframes)
- Era: 2018–2021. Phones: slab-style Google Pixel (single rear camera bump, matte black, rounded rectangle), Android-style status bar; calculator UI with dark keypad.
- ANOM logo motif: stylised "A N Ø M" letters (we render a neutral stylisation, not a logo copy).
- Raid imagery: Australian/European police tactical teams, night raids, evidence tables with vacuum-sealed cocaine bricks, cash bundles, handguns.
- Server room: rack servers in a Baltic city (Šiauliai, Lithuania — reported 2025); we label only "THIRD COUNTRY" on-screen, with a small "(reported: Lithuania)" annotation.
- Map: 100+ country pings; strongest clusters Australia, Europe, South America, Middle East (per DOJ/Europol emphasis).

### 6. Narration fact-check (line by line)
| Line | Verified by |
|---|---|
| "In 2018, the FBI went into the phone business." | CHS offered ANOM to FBI in 2018; first devices Oct 2018 (affidavit). |
| "…shut down Phantom Secure, a phone network built for criminals…" | DOJ: Phantom Secure takedown 2018. |
| "…an informant facing prison handed them his next device: ANOM." | Affidavit: CHS cooperated for possible reduced sentence. |
| "Stripped-down Google Pixels." | Vice teardown; RTE. |
| "…hid inside a working calculator. Type a sum, hit equals… a secret login appeared." | RTE / Schneier summary of Vice teardown. |
| "In October 2018, the first phones went to old Phantom dealers." | Affidavit (three former Phantom Secure distributors, Oct 2018). |
| "Then crime bosses started vouching for it." | AFP: "criminal influencers" (e.g., Hakan Ayik) promoted it. |
| "Twelve thousand devices. Three hundred syndicates. Over a hundred countries." | DOJ. |
| "Every message carried a hidden copy… a server in a third country, then to the FBI." | Affidavit / iBot server; Lithuania court reporting. |
| "Twenty-seven million messages. Forty-five languages." | DOJ / AP. |
| "Drug shipments. Murder plots." | Europol seizures; AFP acted on 20 threats to kill. |
| "In June 2021, the trap snapped shut… sixteen countries… eight hundred arrests… eight tons of cocaine." | Europol (7–8 June 2021 action days). |
| "They'd bought it from the FBI." | DOJ: "For the first time, the FBI operated its own encrypted device company." |

### 7. Not verified → excluded from narration
- The commonly repeated "$120,000 paid to the informant" and "50 beta devices" — not confirmed in available sources.
- Exact quote wording from FBI San Diego / USAO press-conference speakers — not retrievable verbatim, so no direct quotes from them are used.
- Specific Pixel model numbers (3a/4a) — reporting varies; visuals show a generic Pixel-style slab.
- Note: FBI did not review messages from U.S.-based ANOM users; the closing line therefore avoids "read every word."

### Sources
- [DOJ USAO-SDCA — FBI's Encrypted Phone Platform Infiltrated Hundreds of Criminal Syndicates](https://www.justice.gov/usao-sdca/pr/fbi-s-encrypted-phone-platform-infiltrated-hundreds-criminal-syndicates-result-massive) (mirror: [GlobalSecurity](https://www.globalsecurity.org/security/library/news/2021/06/sec-210608-doj-usagdc01.htm))
- [Europol — 800 criminals arrested in biggest ever law enforcement operation against encrypted communication](https://europol.europa.eu/newsroom/news/800-criminals-arrested-in-biggest-ever-law-enforcement-operation-against-encrypted-communication)
- [AFP — AFP-led Operation Ironside smashes organised crime](https://www.afp.gov.au/news-centre/media-release/afp-led-operation-ironside-smashes-organised-crime)
- [AFP — Operation Ironside history page](https://afp.gov.au/about-us/history/unique-stories/operation-ironside)
- [NPR — drug rings, Operation Trojan Shield](https://www.npr.org/2021/06/08/1004332551/drug-rings-platform-operation-trojan-shield-anom-operation-greenlight)
- [Spectrum/AP — Down Under criminals tricked into using FBI-run message app](https://spectrumlocalnews.com/ap-online/2021/06/08/down-under-criminals-tricked-into-using-fbi-run-message-app)
- [VOA — How a fake FBI encrypted device ensnared criminals](https://www.voanews.com/a/usa_how-fake-fbi-encrypted-device-ensnared-criminals-around-world/6206793.html)
- [Vice — ANOM phone ArcaneOS](https://www.vice.com/en/article/anom-phone-arcaneos-fbi-backdoor) · [Engadget summary](https://www.engadget.com/fbi-anom-phone-arcaneos-180523267.html)
- [RTE Brainstorm — How a phone designed for criminals was controlled by the police](https://www.rte.ie/brainstorm/2025/0206/1494992-anom-encrypted-messaging-phone-criminals-law-enforcement/)
- [Schneier — Analysis of the FBI's Anom phone](https://www.schneier.com/blog/archives/2021/07/analysis-of-the-fbis-anom-phone.html)
- [404 Media — Revealed: the country that secretly wiretapped the world for the FBI](https://404media.co/revealed-the-country-that-secretly-wiretapped-the-world-for-the-fbi)
- [LRT — FBI-run encrypted phone data was stored on server in Lithuania](https://www.lrt.lt/en/news-in-english/19/2697631/report-fbi-run-encrypted-phone-data-was-stored-on-server-in-lithuania)
- [The New Daily — AFP didn't create ANoM](https://www.thenewdaily.com.au/news/2021/06/09/afp-anom-crime-app)
- [Canberra Times — Inside Operation Ironside](https://www.canberratimes.com.au/story/7290341/inside-operation-ironside-a-global-operation-duping-hundreds-of-underworld-figures/)
- [SBS — Hakan Ayik arrested in Türkiye](https://www.sbs.com.au/news/article/australias-facebook-gangster-hakan-ayik-arrested-in-turkiye-after-decade-on-the-run/1ynsijjd2)
- [Lawfare — Legal Tetris and the FBI's ANOM program](https://www.lawfaremedia.org/article/legal-tetris-and-fbis-anom-program)

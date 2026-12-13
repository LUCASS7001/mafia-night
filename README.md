<div align="center">

<img src="favicon.svg" width="96" alt="">

# ليلة المافيا · Mafia Night

**لعبة مافيا أونلاين بالعربي والإنجليزي. افتح غرفة، شارك الكود، وكل لاعب يلعب من موبايله.**

**Online Mafia in Arabic & English. Create a room, share the code, everyone plays from their own phone.**

</div>

---

## العربي

### شو هي؟
لعبة مافيا كاملة بتشتغل بالمتصفح، بدون تسجيل وبدون سيرفر:

- **غرف أونلاين** بكود من 5 أحرف ورابط و QR. كل لاعب بيدخل من جهازه.
- **راوي تلقائي** بيدير الليل والفجر والنقاش والتصويت، مع مؤقتات.
- **8 أدوار:** العرّاب، مافيا، الطبيب، المحقق، الحارس، القنّاص، المجنون، المواطن.
- **دردشة** للمدينة، وهمس سري للمافيا، ومقبرة للأموات.
- **جو سينمائي:** مدينة بالليل والنهار، كروت أدوار بتنقلب، أصوات مولّدة، وراوي صوتي.
- **بوتات** لتجربة اللعبة أو لتكملة العدد.
- إذا عملت تحديث للصفحة، بترجع لنفس اللعبة تلقائياً.

### كيف نلعب
1. واحد بيفتح غرفة وبيبعت الرابط أو الكود.
2. الكل بيكشف دوره السري.
3. **الليل:** كل دور بيستعمل قدرته بالسر.
4. **الفجر:** الراوي بيعلن مين مات.
5. **النهار:** نقاش، وبعدين تصويت لطرد حدا.
6. المدينة بتربح إذا طلعت كل المافيا. المافيا بتربح إذا صار عددها قد الباقيين. المجنون بيربح لحاله إذا انطرد.

---

## English

### What is it?
A complete Mafia party game that runs in the browser, with no accounts and no server:

- **Online rooms** with a 5-letter code, link and QR. Everyone joins from their own device.
- **Automatic narrator** runs night, dawn, discussion and voting, with timers.
- **8 roles:** Godfather, Mafia, Doctor, Detective, Bodyguard, Sniper, Jester, Citizen.
- **Chat** for the town, secret mafia whispers, and a graveyard for the dead.
- **Cinematic feel:** a living city skyline from night to day, flipping role cards, synthesized sound, and a voice narrator.
- **Bots** to try the game or fill seats.
- Refresh the page and you rejoin the same game.

### Roles
| Role | Team | Night power |
|---|---|---|
| Godfather | Mafia | Final say on the kill; appears innocent to the Detective |
| Mafia | Mafia | Votes with the mafia on a victim |
| Doctor | Town | Protects one player (not the same one two nights in a row) |
| Detective | Town | Learns whether a player is mafia |
| Bodyguard | Town | Guards a player and dies in their place if attacked |
| Sniper | Town | One bullet per game; shooting an innocent kills the Sniper too |
| Jester | Solo | Wins by getting voted out |
| Citizen | Town | No power; logic and votes |

### How it works
The host's browser runs the game. Players connect to it directly over WebRTC ([PeerJS](https://peerjs.com)), so there is no backend to deploy. Each player only ever receives their own role and what their role is allowed to see.

**Limits:** if the host closes the tab, the room ends. A small number of very strict mobile or corporate networks block direct peer connections; switching to another network (or Wi-Fi) usually fixes it.

### Run locally
ES modules need a web server (opening the file directly won't work):

```bash
python -m http.server 8000
# open http://localhost:8000
```

To test multiplayer on one computer, open a second browser tab and join with the room code.

### Deploy on GitHub Pages
1. Push this folder to a GitHub repository.
2. **Settings → Pages → Source: Deploy from a branch → `main` / root**.
3. Your game is live at `https://<username>.github.io/<repo>/`.

### Project structure
```
index.html          page shell
css/style.css       all styles (night/day scene, cards, layout)
js/app.js           UI, screens, host/client wiring
js/engine.js        game rules, runs on the host only, plus bots
js/net.js           PeerJS rooms and reconnection
js/roles.js         role definitions and auto composition
js/i18n.js          Arabic / English text
js/audio.js         synthesized sound + speech narrator
```

## License
MIT

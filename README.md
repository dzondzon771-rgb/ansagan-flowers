# Ansagan Flowers · Python және Firebase

Веб-дүкен Flask арқылы жұмыс істейді. Firebase Admin SDK серверден Cloud Firestore дерекқорына қосылады. Браузерге Firebase кілті берілмейді. Әкімші панелі құпиясөзбен қорғалған.

## Windows жүйесінде іске қосу

1. Python 3.12 орнатыңыз. [Firebase Console](https://console.firebase.google.com/) ішінде жоба ашып, Firestore Database бөлімінде (default) дерекқорын Production mode режимінде жасаңыз. Клиенттерге тікелей жазуға рұқсат берудің қажеті жоқ.
2. Project settings → General ішінен Project ID мәнін алыңыз. Серверге Firestore оқу және жазу рұқсаты бар қызметтік аккаунт қажет. Оның JSON кілтін жоба қалтасынан тыс сақтаңыз. Кілтті GitHub-қа жүктемеңіз.
3. Осы қалтада PowerShell ашыңыз. Жоба атауы мен файл жолын өзіңіздікіне ауыстырыңыз.

~~~powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
$env:FIREBASE_PROJECT_ID = "your-project-id"
$env:GOOGLE_APPLICATION_CREDENTIALS = "C:\Keys\firebase.json"
$env:SECRET_KEY = .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_hex(32))"
$env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new("", (Read-Host "Әкімші құпиясөзі" -AsSecureString)).Password
~~~

Айнымалылар осы PowerShell терезесінде қолданылады. SECRET_KEY өзгерсе, бұрынғы сессиялар аяқталады. Жария серверде тұрақты құпия мәндерді пайдаланыңыз, HTTPS=1 орнатыңыз және Flask әзірлеу серверінің орнына WSGI серверін қолданыңыз.

## Дерек жүктеу

Жаңа дүкенге 36 гүл шоғын қосу үшін төмендегі пәрменді орындаңыз.

~~~powershell
.\.venv\Scripts\python.exe store.py
~~~

Бұрынғы дүкеннің shop.sqlite файлы бар болса, үлгі каталогты жүктемей тұрып мына пәрменді қолданыңыз.

~~~powershell
.\.venv\Scripts\python.exe store.py --sqlite "C:\Data\shop.sqlite"
~~~

Импорт бастапқы файлды тек оқиды. flowers және orders жинақтарында бірдей ID бар жазбалар сақталады. Әр құжат жеке жазылады. Үзіліп қалса, пәрменді қайталаңыз. .afb көшірмесін /admin арқылы бұрынғы құпиясөзбен ашыңыз. Тапсырыста аты мен телефоны сақталуы мүмкін. Көшірмелерді қорғалған жерде ұстаңыз.

## Дүкен

~~~powershell
.\.venv\Scripts\python.exe app.py
~~~

[Дүкен](http://127.0.0.1:5000/) · [Әкімші панелі](http://127.0.0.1:5000/admin)

WhatsApp нөмірі бастапқы жобадан сақталды. Тапсырыс WhatsApp ашылғанға дейін жазылады. Хабарламаны сатып алушы өзі жібереді. Себет пен таңдаулылар браузердің қолтаңбасы бар сессиясында сақталады. Әкімші беті есеп үшін барлық тапсырысты оқиды. Тапсырыс көбейгенде Firestore оқу шығынын бақылаңыз.

## Консоль

Данамен сатылатын гүлдер мен касса бөлек stems және sales жинақтарында сақталады. Консольді сенімді компьютерде іске қосыңыз.

~~~powershell
.\.venv\Scripts\python.exe console.py
~~~

Ескі деректерді көшіру үшін бірінші іске қосқанда console.py соңына "C:\Data\shop.txt" жолын қосыңыз.

## Тесттер

~~~powershell
.\.venv\Scripts\python.exe -m unittest -v
~~~

Тесттер Firebase тіркелгісінсіз орындалады. Олар уақытша SQLite файлын және жедел жадтағы сынақ деректерін пайдаланады.

## Firebase Hosting

https://ansagan-flowers-771-9f32.web.app

Жария беттерді Python құрастырады. Себет пен WhatsApp сілтемесі браузерде жұмыс істейді. Қонақтар сатылымдағы тауарларды оқи алады және жаңа өтінім қоса алады. Бір тапсырыста 8 түрлі гүл шоғына дейін болуы мүмкін. Сайттағы /admin.html панелі Firebase Authentication арқылы жұмыс істейді. Firestore ережелеріндегі manager UID мәні бір әкімшіге тиесілі. Жергілікті Flask панелі де қолжетімді. Жария каталог бет ашылғанда Firestore базасынан жаңарады. Firestore ескі бағамен жіберілген өтінімді қабылдамайды.

Google Cloud ADC арқылы кірген компьютерде JSON кілтінің жолын орнату қажет емес. Жоба қалтасында Python кітапханалары және Firebase CLI орнатылған кезде төмендегі пәрмендерді қолданыңыз.

~~~powershell
$env:FIREBASE_PROJECT_ID = "ansagan-flowers-771-9f32"
.\.venv\Scripts\python.exe build_public.py
firebase login
firebase deploy --only hosting --project ansagan-flowers-771-9f32
~~~

Тек public қалтасын жариялаңыз. Тапсырысты клиентпен WhatsApp арқылы растаңыз.


// Tutorials: appointments, reminders, hospital ward and admission.
export const tours = {
  appointments: {
    title: 'Appointments',
    steps: [
      {
        title: 'Your appointment book',
        body: 'All booked visits in one place, shown on a calendar or as a list. Use it to see how busy a day is and to book the next visit.',
      },
      {
        target: 'page-actions',
        title: 'View and booking',
        body: 'Switch between “Calendar” and “List”, then press “New appointment” to book a visit.',
      },
      {
        target: 'appointments-nav',
        alt: 'appointments-list',
        title: 'Move through months',
        body: 'Use the arrows to go to the previous or next month, and “Today” to come back to the current one.',
      },
      {
        target: 'appointments-grid',
        alt: 'appointments-list',
        title: 'Days and visits',
        body: 'Each visit shows its time and the pet’s name. Click a visit to open or edit it, or click an empty day to book a new one on that date.',
      },
    ],
  },

  'appointment-form': {
    title: 'Book an appointment',
    steps: [
      {
        title: 'Book a visit',
        body: 'Choose the patient and when they will come. Only the patient and the date are required.',
      },
      {
        target: 'appointment-form-patient',
        title: 'Choose the patient',
        body: 'Pick the animal from the list; the owner’s name is shown next to it. The patient must be registered first.',
      },
      {
        target: 'appointment-form-when',
        title: 'Date, type and repeat',
        body: 'Set the date, time, type and duration. “Repeats” books the same visit again weekly, monthly, quarterly or yearly.',
      },
      {
        target: 'modal-footer',
        title: 'Save the booking',
        body: 'Press “Book appointment” to add it to the calendar.',
      },
    ],
  },

  reminders: {
    title: 'Reminders',
    steps: [
      {
        title: 'Reminders for owners',
        body: 'Messages about vaccines, follow-ups and appointments are prepared here, so owners are not forgotten.',
      },
      {
        target: 'reminders-notice',
        alt: 'page-actions',
        title: 'Sending is not connected',
        body: 'No SMS or WhatsApp service is connected yet. Reminders are prepared and recorded, but nothing is delivered to owners; they are logged as “Not sent”.',
      },
      {
        target: 'reminders-tabs',
        title: 'Four tabs',
        body: '“Due” lists what needs a reminder, “Outbox” holds queued messages, “History” shows all of them, and “Settings” (for users who may manage settings) sets timing and message templates.',
      },
      {
        target: 'reminders-queue',
        alt: 'reminders-tabs',
        title: 'Queue reminders',
        body: 'Tick the vaccines, follow-ups and appointments you want, choose SMS or WhatsApp, then press “Queue”. They move to the Outbox, where you can edit them.',
      },
      {
        target: 'page-actions',
        title: 'Write your own',
        body: 'Press “New message” to write a message for one patient’s owner, starting from a template. Use “Add to outbox” to keep it for later.',
      },
    ],
  },

  hospital: {
    title: 'Hospital',
    steps: [
      {
        title: 'The ward board',
        body: 'Every patient currently in the hospital or boarding, with their kennel and today’s treatments. Click a card to open the patient’s stay.',
      },
      {
        target: 'page-actions',
        title: 'Admit a patient',
        body: 'Press “Admit patient” when an animal is hospitalised or boarded. You choose the patient, kennel and reason.',
      },
      {
        target: 'hospital-views',
        title: 'Board and discharged',
        body: '“Ward board” shows who is in now. “Discharged” lists past stays, which you can still open.',
      },
      {
        target: 'hospital-board',
        title: 'Patient cards',
        body: 'Each card shows the kennel, day of stay, the next treatment, overdue treatments and the latest vitals. Critical patients are marked and listed first.',
      },
    ],
  },

  'admit-form': {
    title: 'Admit a patient',
    steps: [
      {
        title: 'Admit to the hospital',
        body: 'Fill in who is being admitted and why. You can add treatments and vitals on the next screen.',
      },
      {
        target: 'hospital-admit-form',
        title: 'Admission details',
        body: 'Choose the patient, whether it is “Hospital” or “Boarding”, the kennel, the reason, the attending vet and the diet. Tick “Critical patient” to show it first on the board.',
      },
      {
        target: 'modal-footer',
        title: 'Admit',
        body: 'Press “Admit” to open the new stay.',
      },
    ],
  },

  admission: {
    title: 'Hospital stay',
    steps: [
      {
        title: 'One hospital stay',
        body: 'The day-to-day record of this patient in hospital: treatments to give, vitals and admission details.',
      },
      {
        target: 'page-actions',
        title: 'Critical and discharge',
        body: '“Mark critical” puts the patient first on the board. “Discharge” ends the stay and lets you write a discharge summary.',
      },
      {
        target: 'admission-tabs',
        title: 'Three tabs',
        body: 'Switch between “Treatment sheet”, “Vitals” and “Details” of the stay.',
      },
      {
        target: 'admission-sheet',
        alt: 'admission-tabs',
        title: 'Treatment sheet',
        body: 'Pick a day with the arrows. Press “Given” when a dose is done or the skip button to skip it; undo if you made a mistake. Late doses show as overdue.',
      },
      {
        target: 'admission-treatments',
        alt: 'admission-tabs',
        title: 'Treatment list',
        body: 'Press “Add” to enter a medication with its dose, route and times (SID, BID, TID, QID or your own). Click a treatment to edit or remove it.',
      },
      {
        target: 'admission-vitals-form',
        alt: 'admission-vitals-latest',
        title: 'Vitals',
        body: 'On the “Vitals” tab, record temperature, heart and breathing rate, weight and more. The latest values and small trend lines appear on top, and every entry is kept in the table.',
      },
      {
        target: 'admission-details',
        alt: 'admission-tabs',
        title: 'Stay details',
        body: 'On the “Details” tab you can change the kennel, attending vet, reason and diet. Press “Save” to keep the changes.',
      },
    ],
  },
}

export const routes = [
  [/^\/appointments\/?$/, 'appointments'],
  [/^\/reminders\/?$/, 'reminders'],
  [/^\/hospital\/?$/, 'hospital'],
  [/^\/hospital\/[^/]+\/?$/, 'admission'],
]

export const fa = {
  // tour titles
  'Book an appointment': 'ثبت نوبت',
  'Hospital stay': 'دوره بستری',
  'Admit a patient': 'بستری کردن بیمار',

  // appointments
  'Your appointment book': 'دفتر نوبت‌های شما',
  'All booked visits in one place, shown on a calendar or as a list. Use it to see how busy a day is and to book the next visit.':
    'همه ویزیت‌های رزروشده در یک جا، روی تقویم یا به‌صورت فهرست. با آن می‌بینید یک روز چقدر شلوغ است و ویزیت بعدی را ثبت می‌کنید.',
  'View and booking': 'نمایش و ثبت نوبت',
  'Switch between “Calendar” and “List”, then press “New appointment” to book a visit.':
    'بین «تقویم» و «فهرست» جابه‌جا شوید و برای ثبت ویزیت «نوبت جدید» را بزنید.',
  'Move through months': 'جابه‌جایی بین ماه‌ها',
  'Use the arrows to go to the previous or next month, and “Today” to come back to the current one.':
    'با پیکان‌ها به ماه قبل یا بعد بروید و با «امروز» به ماه جاری برگردید.',
  'Days and visits': 'روزها و ویزیت‌ها',
  'Each visit shows its time and the pet’s name. Click a visit to open or edit it, or click an empty day to book a new one on that date.':
    'هر ویزیت با زمان و نام حیوان نمایش داده می‌شود. روی ویزیت کلیک کنید تا باز یا ویرایش شود، یا روی یک روز خالی کلیک کنید تا در همان تاریخ نوبت جدید ثبت شود.',

  // appointment form
  'Book a visit': 'ثبت یک ویزیت',
  'Choose the patient and when they will come. Only the patient and the date are required.':
    'بیمار و زمان مراجعه را انتخاب کنید. فقط بیمار و تاریخ الزامی است.',
  'Choose the patient': 'انتخاب بیمار',
  'Pick the animal from the list; the owner’s name is shown next to it. The patient must be registered first.':
    'حیوان را از فهرست انتخاب کنید؛ نام صاحب کنار آن نوشته شده است. بیمار باید از قبل ثبت شده باشد.',
  'Date, type and repeat': 'تاریخ، نوع و تکرار',
  'Set the date, time, type and duration. “Repeats” books the same visit again weekly, monthly, quarterly or yearly.':
    'تاریخ، زمان، نوع و مدت را تعیین کنید. «تکرار» همان ویزیت را هفتگی، ماهانه، سه‌ماهه یا سالانه دوباره ثبت می‌کند.',
  'Save the booking': 'ذخیره نوبت',
  'Press “Book appointment” to add it to the calendar.': 'برای افزودن به تقویم «ثبت نوبت» را بزنید.',

  // reminders
  'Reminders for owners': 'یادآور برای صاحبان',
  'Messages about vaccines, follow-ups and appointments are prepared here, so owners are not forgotten.':
    'پیام‌های مربوط به واکسن، پیگیری و نوبت‌ها اینجا آماده می‌شوند تا صاحبان حیوانات فراموش نشوند.',
  'Sending is not connected': 'ارسال هنوز وصل نشده',
  'No SMS or WhatsApp service is connected yet. Reminders are prepared and recorded, but nothing is delivered to owners; they are logged as “Not sent”.':
    'هنوز سرویس پیامک یا واتساپ وصل نشده است. یادآورها آماده و ثبت می‌شوند اما چیزی به صاحبان تحویل داده نمی‌شود؛ آن‌ها «ارسال‌نشده» ثبت می‌شوند.',
  'Four tabs': 'چهار زبانه',
  '“Due” lists what needs a reminder, “Outbox” holds queued messages, “History” shows all of them, and “Settings” (for users who may manage settings) sets timing and message templates.':
    '«موعد» مواردی را که یادآور می‌خواهند فهرست می‌کند، «صندوق ارسال» پیام‌های در صف را نگه می‌دارد، «تاریخچه» همه را نشان می‌دهد و «تنظیمات» (برای کاربرانی که اجازه مدیریت تنظیمات دارند) زمان‌بندی و قالب پیام‌ها را تعیین می‌کند.',
  'Queue reminders': 'صف کردن یادآورها',
  'Tick the vaccines, follow-ups and appointments you want, choose SMS or WhatsApp, then press “Queue”. They move to the Outbox, where you can edit them.':
    'واکسن‌ها، پیگیری‌ها و نوبت‌های دلخواه را علامت بزنید، پیامک یا واتساپ را انتخاب کنید و دکمه «افزودن به صف» را بزنید. آن‌ها به صندوق ارسال می‌روند و می‌توانید ویرایششان کنید.',
  'Write your own': 'پیام دلخواه بنویسید',
  'Press “New message” to write a message for one patient’s owner, starting from a template. Use “Add to outbox” to keep it for later.':
    'با «پیام جدید» برای صاحب یک بیمار پیام بنویسید؛ از یک قالب شروع می‌شود. با «افزودن به صندوق ارسال» آن را برای بعد نگه دارید.',

  // hospital
  'The ward board': 'تابلوی بخش',
  'Every patient currently in the hospital or boarding, with their kennel and today’s treatments. Click a card to open the patient’s stay.':
    'همه بیمارانی که اکنون بستری یا در پانسیون هستند، با قفس و درمان‌های امروز. روی کارت کلیک کنید تا دوره بستری باز شود.',
  'Press “Admit patient” when an animal is hospitalised or boarded. You choose the patient, kennel and reason.':
    'وقتی حیوانی بستری یا در پانسیون پذیرش می‌شود «بستری کردن بیمار» را بزنید. بیمار، قفس و علت را انتخاب می‌کنید.',
  'Board and discharged': 'تابلو و ترخیص‌شده‌ها',
  '“Ward board” shows who is in now. “Discharged” lists past stays, which you can still open.':
    '«تابلوی بخش» نشان می‌دهد چه کسی اکنون بستری است. «ترخیص‌شده» دوره‌های گذشته را فهرست می‌کند که هنوز می‌توانید بازشان کنید.',
  'Patient cards': 'کارت بیماران',
  'Each card shows the kennel, day of stay, the next treatment, overdue treatments and the latest vitals. Critical patients are marked and listed first.':
    'هر کارت قفس، روز بستری، درمان بعدی، درمان‌های عقب‌افتاده و آخرین علائم حیاتی را نشان می‌دهد. بیماران بحرانی علامت دارند و اول فهرست می‌آیند.',

  // admit form
  'Admit to the hospital': 'بستری در بیمارستان',
  'Fill in who is being admitted and why. You can add treatments and vitals on the next screen.':
    'مشخص کنید چه کسی و به چه علت بستری می‌شود. درمان‌ها و علائم حیاتی را در صفحه بعد اضافه می‌کنید.',
  'Admission details': 'اطلاعات پذیرش',
  'Choose the patient, whether it is “Hospital” or “Boarding”, the kennel, the reason, the attending vet and the diet. Tick “Critical patient” to show it first on the board.':
    'بیمار، «بستری» یا «پانسیون» بودن، قفس، علت، دامپزشک معالج و رژیم غذایی را مشخص کنید. با «بیمار بحرانی» او در تابلو اول نمایش داده می‌شود.',
  'Press “Admit” to open the new stay.': 'برای ایجاد دوره بستری جدید «بستری» را بزنید.',

  // admission
  'One hospital stay': 'یک دوره بستری',
  'The day-to-day record of this patient in hospital: treatments to give, vitals and admission details.':
    'پرونده روزانه این بیمار در بیمارستان: درمان‌هایی که باید داده شود، علائم حیاتی و اطلاعات پذیرش.',
  'Critical and discharge': 'بحرانی و ترخیص',
  '“Mark critical” puts the patient first on the board. “Discharge” ends the stay and lets you write a discharge summary.':
    '«علامت‌گذاری بحرانی» بیمار را اول تابلو می‌گذارد. «ترخیص» دوره بستری را پایان می‌دهد و خلاصه ترخیص را می‌نویسید.',
  'Three tabs': 'سه زبانه',
  'Switch between “Treatment sheet”, “Vitals” and “Details” of the stay.':
    'بین «برگه درمان»، «علائم حیاتی» و «جزئیات» دوره بستری جابه‌جا شوید.',
  'Treatment sheet': 'برگه درمان',
  'Pick a day with the arrows. Press “Given” when a dose is done or the skip button to skip it; undo if you made a mistake. Late doses show as overdue.':
    'با پیکان‌ها روز را انتخاب کنید. وقتی دوزی داده شد «تزریق» را بزنید یا با دکمه رد کردن از آن بگذرید؛ اگر اشتباه شد بازگردانی کنید. دوزهای دیرشده «گذشته از موعد» نمایش داده می‌شوند.',
  'Treatment list': 'فهرست درمان‌ها',
  'Press “Add” to enter a medication with its dose, route and times (SID, BID, TID, QID or your own). Click a treatment to edit or remove it.':
    'با «افزودن» دارو را با دوز، مسیر و ساعت‌ها (SID، BID، TID، QID یا دلخواه) وارد کنید. روی یک درمان کلیک کنید تا ویرایش یا حذف شود.',
  'On the “Vitals” tab, record temperature, heart and breathing rate, weight and more. The latest values and small trend lines appear on top, and every entry is kept in the table.':
    'در زبانه «علائم حیاتی» دما، ضربان قلب، تنفس، وزن و موارد دیگر را ثبت کنید. آخرین مقادیر و نمودارهای کوچک روند بالا نمایش داده می‌شوند و هر ثبت در جدول می‌ماند.',
  'Stay details': 'جزئیات دوره',
  'On the “Details” tab you can change the kennel, attending vet, reason and diet. Press “Save” to keep the changes.':
    'در زبانه «جزئیات» می‌توانید قفس، دامپزشک معالج، علت و رژیم غذایی را تغییر دهید. برای ذخیره «ذخیره» را بزنید.',
}

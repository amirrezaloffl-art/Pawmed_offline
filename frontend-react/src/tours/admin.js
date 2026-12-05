// Tutorials: templates, reports, activity log, trash, team, settings.
export const tours = {
  templates: {
    title: 'Templates',
    steps: [
      {
        title: 'Save time with templates',
        body: 'Templates stop you retyping the same things. “Quick text” holds short phrases you insert with a shortcut; “Record templates” hold pre-filled department forms.',
      },
      {
        target: 'page-actions',
        title: 'New quick text',
        body: 'Give the phrase a name, a shortcut (letters, numbers, - or _) and the text. Then type ; plus the shortcut in any text box to insert it.',
      },
      {
        target: 'templates-list',
        title: 'Your saved templates',
        body: 'Under “Quick text”, click one to edit or delete it. Under “Record templates”, save a filled-in record with “Save as template” in the department record, then delete old ones here.',
      },
    ],
  },

  reports: {
    title: 'Reports',
    steps: [
      {
        title: 'How the clinic is doing',
        body: 'Money collected, what clients owe and how busy you are, for any period. Four tabs sit under the heading: Overview, Revenue, Clients and Debtors.',
      },
      {
        target: 'page-actions',
        title: 'Choose the period',
        body: 'Pick the date range for every figure on the page, from This month to All time. With several branches you can also pick a branch.',
      },
      {
        target: 'reports-content',
        title: 'The figures',
        body: 'Overview shows money collected, outstanding and stock alerts, with a 12-month chart. Revenue splits income by vet, department and payment method. Clients shows new, returning and lapsed clients. Debtors lists who owes you money, with a Remind button.',
      },
      {
        target: 'reports-note',
        title: 'Collected or billed?',
        body: 'Collected is money actually received in the period. Billed is the total of invoices dated in the period. They can differ.',
      },
    ],
  },

  activity: {
    title: 'Activity log',
    steps: [
      {
        title: 'Who did what',
        body: 'A record of changes made in the system, newest first. Admins and vets also see an “Audit trail” tab with before-and-after details for each change.',
      },
      {
        target: 'activity-search',
        title: 'Search the log',
        body: 'Type a name, an invoice number or an action to narrow the list.',
      },
      {
        target: 'activity-table',
        title: 'The log',
        body: 'Each row shows when it happened, what kind of action it was and the details. Click the column headings to sort.',
      },
    ],
  },

  trash: {
    title: 'Trash',
    steps: [
      {
        title: 'Archived records',
        body: 'When something is deleted in PawMed it is only archived. It waits here until you restore it or remove it for good.',
      },
      {
        target: 'trash-kinds',
        title: 'Pick a type',
        body: 'Switch between patients, appointments, invoices, estimates, inventory, pet shop orders and vaccinations.',
      },
      {
        target: 'trash-list',
        title: 'Restore or delete',
        body: '“Restore” brings the record back where it was. The bin icon, shown to users allowed to purge, deletes it permanently and cannot be undone.',
      },
    ],
  },

  users: {
    title: 'Team',
    steps: [
      {
        title: 'Your team',
        body: 'Everyone who can sign in to PawMed, and what they are allowed to do. Only admins can see this page.',
      },
      {
        target: 'page-actions',
        title: 'Add a member',
        body: 'Create a login for a new colleague with a username, a password and a role.',
      },
      {
        target: 'users-table',
        title: 'Roles and status',
        body: 'Each person has a role (admin, vet, nurse or receptionist) and is active or inactive. Click a row to change the role, set a new password or deactivate them.',
      },
    ],
  },

  'user-form': {
    title: 'Add a team member',
    steps: [
      {
        title: 'New team member',
        body: 'Fill in who they are and what they can do. They can sign in as soon as you save.',
      },
      {
        title: 'Name and sign-in',
        body: 'Full name is what colleagues see. The username and password are what they type to sign in; the username cannot be changed later.',
      },
      {
        title: 'Choose a role',
        body: 'The role decides which pages and actions they get: admin, vet, nurse or receptionist. If you have branches, set their home branch too.',
      },
      {
        target: 'modal-footer',
        title: 'Add the member',
        body: 'Press “Add member” to create the login.',
      },
    ],
  },

  settings: {
    title: 'Settings',
    steps: [
      {
        title: 'Set up your clinic',
        body: 'Clinic details, alert levels, backups, online sync and branches live here. Only admins can change them; everyone can set their own appearance.',
      },
      {
        target: 'settings-clinic',
        alt: 'settings-appearance',
        title: 'Clinic details',
        body: 'Your clinic’s name, address, phone and currency. They appear on invoices and printouts.',
      },
      {
        target: 'settings-alerts',
        alt: 'settings-appearance',
        title: 'Stock alerts',
        body: 'Set the quantity at which an item counts as low, and how many days ahead to warn about expiry.',
      },
      {
        target: 'settings-defaults',
        alt: 'settings-appearance',
        title: 'Defaults',
        body: 'The usual follow-up interval and the calendar new devices start with. Press “Save settings” after changing any of the cards above.',
      },
      {
        target: 'settings-backup',
        alt: 'settings-appearance',
        title: 'Data & backup',
        body: '“Back up now” exports owners, patients, visits, invoices and stock to a file. “Restore from file” merges a backup back in, for example on another PC.',
      },
      {
        target: 'settings-sync',
        alt: 'settings-appearance',
        title: 'Online sync',
        body: 'Connect this PC to your clinic’s website account. Data is then kept in step automatically, when you press “Sync now” and when you close the app.',
      },
      {
        target: 'settings-branches',
        alt: 'settings-appearance',
        title: 'Branches',
        body: 'Add your clinic locations here. Patients, owners and stock are shared; appointments, invoices, payments and the cash desk are kept per branch.',
      },
      {
        target: 'settings-snapshots',
        alt: 'settings-appearance',
        title: 'Full snapshots',
        body: 'A complete copy of everything, taken automatically each day. Use “Take snapshot now” before big changes, or restore or download an older one.',
      },
      {
        target: 'settings-appearance',
        title: 'Your appearance',
        body: 'Choose language, theme and calendar. These are remembered on this device only.',
      },
    ],
  },
}

export const routes = [
  [/^\/templates\/?$/, 'templates'],
  [/^\/reports\/?$/, 'reports'],
  [/^\/activity\/?$/, 'activity'],
  [/^\/trash\/?$/, 'trash'],
  [/^\/users\/?$/, 'users'],
  [/^\/settings\/?$/, 'settings'],
]

export const fa = {
  'Add a team member': 'افزودن عضو تیم',

  // templates
  'Save time with templates': 'صرفه‌جویی در وقت با قالب‌ها',
  'Templates stop you retyping the same things. “Quick text” holds short phrases you insert with a shortcut; “Record templates” hold pre-filled department forms.':
    'قالب‌ها نمی‌گذارند یک چیز را بارها تایپ کنید. «متن سریع» عبارت‌های کوتاهی است که با میان‌بر وارد می‌شود و «قالب‌های پرونده» فرم‌های از پیش پرشدهٔ بخش‌هاست.',
  'New quick text': 'متن سریع جدید',
  'Give the phrase a name, a shortcut (letters, numbers, - or _) and the text. Then type ; plus the shortcut in any text box to insert it.':
    'برای عبارت یک نام، یک میان‌بر (حرف، عدد، - یا _) و متن بنویسید. سپس در هر کادر متن، ; و میان‌بر را تایپ کنید تا وارد شود.',
  'Your saved templates': 'قالب‌های ذخیره‌شدهٔ شما',
  'Under “Quick text”, click one to edit or delete it. Under “Record templates”, save a filled-in record with “Save as template” in the department record, then delete old ones here.':
    'در «متن سریع» روی هر مورد کلیک کنید تا ویرایش یا حذف شود. برای «قالب‌های پرونده»، پروندهٔ پرشده را در بخش مربوط با «ذخیره به‌عنوان قالب» ذخیره کنید و قالب‌های قدیمی را اینجا حذف کنید.',

  // reports
  'How the clinic is doing': 'وضعیت درمانگاه',
  'Money collected, what clients owe and how busy you are, for any period. Four tabs sit under the heading: Overview, Revenue, Clients and Debtors.':
    'پول دریافتی، بدهی مشتریان و میزان شلوغی درمانگاه برای هر بازه. چهار زبانه زیر عنوان است: نمای کلی، درآمد، مشتریان و بدهکاران.',
  'Choose the period': 'انتخاب بازه',
  'Pick the date range for every figure on the page, from This month to All time. With several branches you can also pick a branch.':
    'بازهٔ زمانی همهٔ اعداد صفحه را از «این ماه» تا «همیشه» انتخاب کنید. اگر چند شعبه دارید، شعبه را هم می‌توانید انتخاب کنید.',
  'The figures': 'اعداد و نمودارها',
  'Overview shows money collected, outstanding and stock alerts, with a 12-month chart. Revenue splits income by vet, department and payment method. Clients shows new, returning and lapsed clients. Debtors lists who owes you money, with a Remind button.':
    '«نمای کلی» پول دریافتی، مانده و هشدارهای انبار را با نمودار ۱۲ ماهه نشان می‌دهد. «درآمد» را بر پایهٔ دامپزشک، بخش و روش پرداخت جدا می‌کند. «مشتریان» مشتریان جدید، بازگشتی و قدیمی را نشان می‌دهد و «بدهکاران» فهرست بدهکاران با دکمهٔ «یادآوری» است.',
  'Collected or billed?': 'دریافتی یا صادرشده؟',
  'Collected is money actually received in the period. Billed is the total of invoices dated in the period. They can differ.':
    'دریافتی پولی است که در این بازه واقعاً گرفته‌اید. صادرشده مجموع فاکتورهای همین بازه است. این دو ممکن است فرق داشته باشند.',

  // activity
  'Who did what': 'چه کسی چه کرد',
  'A record of changes made in the system, newest first. Admins and vets also see an “Audit trail” tab with before-and-after details for each change.':
    'فهرست تغییراتی که در سامانه انجام شده، تازه‌ترین در بالا. مدیر و دامپزشک زبانهٔ «ردپای تغییرات» را هم می‌بینند که مقدار قبل و بعد هر تغییر را نشان می‌دهد.',
  'Search the log': 'جستجو در گزارش',
  'Type a name, an invoice number or an action to narrow the list.': 'یک نام، شمارهٔ فاکتور یا نوع عملیات بنویسید تا فهرست محدود شود.',
  'The log': 'گزارش فعالیت',
  'Each row shows when it happened, what kind of action it was and the details. Click the column headings to sort.':
    'هر ردیف زمان، نوع عملیات و جزئیات آن را نشان می‌دهد. برای مرتب‌سازی روی عنوان ستون‌ها کلیک کنید.',

  // trash
  'Archived records': 'پرونده‌های بایگانی‌شده',
  'When something is deleted in PawMed it is only archived. It waits here until you restore it or remove it for good.':
    'وقتی چیزی در پاومد حذف می‌شود فقط بایگانی می‌شود و اینجا می‌ماند تا آن را بازیابی کنید یا برای همیشه پاک کنید.',
  'Pick a type': 'انتخاب نوع',
  'Switch between patients, appointments, invoices, estimates, inventory, pet shop orders and vaccinations.':
    'بین بیماران، نوبت‌ها، فاکتورها، پیش‌فاکتورها، انبار، سفارش‌های پت‌شاپ و واکسیناسیون‌ها جابه‌جا شوید.',
  'Restore or delete': 'بازیابی یا حذف',
  '“Restore” brings the record back where it was. The bin icon, shown to users allowed to purge, deletes it permanently and cannot be undone.':
    '«بازیابی» پرونده را به جای قبلی‌اش برمی‌گرداند. آیکن سطل، که فقط برای کاربران مجاز دیده می‌شود، آن را برای همیشه حذف می‌کند و برگشت‌پذیر نیست.',

  // team
  'Your team': 'تیم شما',
  'Everyone who can sign in to PawMed, and what they are allowed to do. Only admins can see this page.':
    'همهٔ کسانی که می‌توانند وارد پاومد شوند و کارهایی که مجازند انجام دهند. فقط مدیر این صفحه را می‌بیند.',
  'Add a member': 'افزودن عضو',
  'Create a login for a new colleague with a username, a password and a role.': 'برای همکار جدید با نام کاربری، گذرواژه و نقش، ورود بسازید.',
  'Roles and status': 'نقش‌ها و وضعیت',
  'Each person has a role (admin, vet, nurse or receptionist) and is active or inactive. Click a row to change the role, set a new password or deactivate them.':
    'هر نفر یک نقش (مدیر، دامپزشک، پرستار یا منشی) دارد و فعال یا غیرفعال است. برای تغییر نقش، گذرواژهٔ تازه یا غیرفعال‌کردن، روی ردیف کلیک کنید.',

  // team member form
  'New team member': 'عضو جدید تیم',
  'Fill in who they are and what they can do. They can sign in as soon as you save.': 'مشخص کنید او کیست و چه کارهایی می‌تواند بکند. به‌محض ذخیره می‌تواند وارد شود.',
  'Name and sign-in': 'نام و ورود',
  'Full name is what colleagues see. The username and password are what they type to sign in; the username cannot be changed later.':
    'نام کامل را همکاران می‌بینند. نام کاربری و گذرواژه همان چیزی است که برای ورود تایپ می‌کند؛ نام کاربری را بعداً نمی‌شود تغییر داد.',
  'Choose a role': 'انتخاب نقش',
  'The role decides which pages and actions they get: admin, vet, nurse or receptionist. If you have branches, set their home branch too.':
    'نقش تعیین می‌کند به کدام صفحه‌ها و کارها دسترسی دارد: مدیر، دامپزشک، پرستار یا منشی. اگر شعبه دارید، شعبهٔ اصلی او را هم تعیین کنید.',
  'Add the member': 'افزودن عضو',
  'Press “Add member” to create the login.': 'برای ساختن ورود، «افزودن عضو» را بزنید.',

  // settings
  'Set up your clinic': 'راه‌اندازی درمانگاه',
  'Clinic details, alert levels, backups, online sync and branches live here. Only admins can change them; everyone can set their own appearance.':
    'مشخصات درمانگاه، سطح هشدارها، پشتیبان‌گیری، همگام‌سازی آنلاین و شعبه‌ها اینجاست. فقط مدیر می‌تواند آن‌ها را تغییر دهد؛ ظاهر برنامه را هر کس برای خودش تنظیم می‌کند.',
  'Clinic details': 'مشخصات درمانگاه',
  'Your clinic’s name, address, phone and currency. They appear on invoices and printouts.': 'نام، نشانی، تلفن و واحد پول درمانگاه. این‌ها روی فاکتورها و چاپ‌ها دیده می‌شوند.',
  'Stock alerts': 'هشدارهای انبار',
  'Set the quantity at which an item counts as low, and how many days ahead to warn about expiry.': 'مشخص کنید از چه تعداد به پایین کالا «کم» حساب شود و از چند روز قبل دربارهٔ انقضا هشدار داده شود.',
  'The usual follow-up interval and the calendar new devices start with. Press “Save settings” after changing any of the cards above.':
    'فاصلهٔ معمول پیگیری و تقویمی که دستگاه‌های جدید با آن شروع می‌کنند. پس از تغییر هر یک از کارت‌های بالا «ذخیرهٔ تنظیمات» را بزنید.',
  '“Back up now” exports owners, patients, visits, invoices and stock to a file. “Restore from file” merges a backup back in, for example on another PC.':
    '«اکنون پشتیبان بگیر» صاحبان، بیماران، ویزیت‌ها، فاکتورها و انبار را در یک فایل ذخیره می‌کند. «بازیابی از فایل» پشتیبان را با داده‌های فعلی ادغام می‌کند، مثلاً روی رایانه‌ای دیگر.',
  'Connect this PC to your clinic’s website account. Data is then kept in step automatically, when you press “Sync now” and when you close the app.':
    'این رایانه را به حساب وب‌سایت درمانگاه وصل کنید. از آن پس داده‌ها خودکار، با زدن «همگام‌سازی اکنون» و هنگام بستن برنامه هماهنگ می‌مانند.',
  'Add your clinic locations here. Patients, owners and stock are shared; appointments, invoices, payments and the cash desk are kept per branch.':
    'مکان‌های درمانگاه را اینجا اضافه کنید. بیماران، صاحبان و انبار مشترک‌اند؛ نوبت‌ها، فاکتورها، پرداخت‌ها و صندوق برای هر شعبه جدا نگه داشته می‌شوند.',
  'A complete copy of everything, taken automatically each day. Use “Take snapshot now” before big changes, or restore or download an older one.':
    'نسخهٔ کامل همه‌چیز که هر روز خودکار گرفته می‌شود. پیش از تغییرات بزرگ «گرفتن نسخه کامل اکنون» را بزنید، یا نسخه‌ای قدیمی‌تر را بازیابی یا دانلود کنید.',
  'Your appearance': 'ظاهر برنامه برای شما',
  'Choose language, theme and calendar. These are remembered on this device only.': 'زبان، پوسته و تقویم را انتخاب کنید. این انتخاب‌ها فقط روی همین دستگاه ذخیره می‌ماند.',
}

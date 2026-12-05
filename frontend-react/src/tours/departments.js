// Tutorials: internal medicine, surgery, radiology, laboratory, dental, pet shop (+ new shop order form).

// Steps shared by the four DeptRecord departments (surgery, radiology, laboratory, dental).
const deptSteps = ({ intro, tabs, tabsBody, form, formBody, extra }) => [
  { title: intro[0], body: intro[1] },
  {
    target: 'dept-picker', alt: 'page-actions',
    title: 'Choose the patient',
    body: 'Search by pet, owner, phone or file number, or pick a recently added patient. Once a record is open, “Change patient” in the page header switches to another animal.',
  },
  ...(tabs ? [{ target: 'dept-modalities', title: tabs, body: tabsBody }] : []),
  {
    target: 'dept-history',
    title: 'Past records',
    body: 'Every saved record of this patient in this section, newest first. Click one to review or edit it.',
  },
  {
    target: 'dept-datetime',
    title: 'Date, new and templates',
    body: 'Set the date and time. “New” starts an empty record; “Apply template…” fills the form from a saved template, and the bookmark button saves the current form as one.',
  },
  { target: 'dept-form', title: form, body: formBody },
  ...(extra ? [extra] : []),
  {
    target: 'dept-billing',
    title: 'Services and consumables',
    body: 'Pick the services performed and the consumables used. Change the quantity with the + and − buttons, or remove a line with the × button.',
  },
  {
    target: 'dept-save',
    title: 'Save the record',
    body: 'Press Save record to store it. Saving again on an opened record updates it; Delete removes it.',
  },
]

export const tours = {
  'internal-medicine': {
    auto: false,   // starts when a patient's record opens (DeptRecord / InternalMedicine)
    title: 'Internal medicine',
    steps: [
      {
        title: 'Consultations and records',
        body: 'Write the medical record of a visit: symptoms, diagnosis, prescriptions and follow-up for one patient. First choose which patient.',
      },
      {
        target: 'dept-picker', alt: 'page-actions',
        title: 'Choose the patient',
        body: 'Search by pet, owner, phone or file number, or pick a recently added patient. Once a record is open, “Change patient” in the page header switches to another animal.',
      },
      {
        target: 'im-history',
        title: 'Past records',
        body: 'Earlier visits of this patient, newest first, with the diagnosis under each date. Click one to review or edit it.',
      },
      {
        target: 'im-date',
        title: 'Visit date',
        body: 'Set the date of the visit. Press “New” to start a fresh record instead of editing the opened one.',
      },
      {
        target: 'im-symptoms',
        title: 'Symptoms',
        body: 'Tap every symptom the patient shows; selected ones are highlighted. Tap again to remove it.',
      },
      {
        target: 'im-diagnosis',
        title: 'Diagnosis',
        body: 'Write your diagnosis in your own words.',
      },
      {
        target: 'im-prescriptions',
        title: 'Prescriptions and follow-up',
        body: 'Choose a drug, then fill in dosage, frequency and duration; “Add” gives another line. Under Follow-up, set when the patient should come back.',
      },
      {
        target: 'dept-billing',
        title: 'Services and consumables',
        body: 'Pick the services performed and the consumables used. Change the quantity with the + and − buttons, or remove a line with the × button.',
      },
      {
        target: 'im-save',
        title: 'Save the record',
        body: 'Press Save record to store it. Saving again on an opened record updates it; Delete removes it.',
      },
    ],
  },

  'dept-surgery': {
    auto: false,   // starts when a patient's record opens (DeptRecord / InternalMedicine)
    title: 'Surgery',
    steps: deptSteps({
      intro: ['Surgical procedures', 'Record operations, operation notes and post-op care for a patient. First choose which patient.'],
      form: 'Operation record',
      formBody: 'Start with weight, temperature and the follow-up dates, then write the history, clinical finding, surgery description, result, note, prescription and reason.',
    }),
  },

  'dept-radiology': {
    auto: false,   // starts when a patient's record opens (DeptRecord / InternalMedicine)
    title: 'Radiology',
    steps: deptSteps({
      intro: ['Imaging reports', 'Record imaging studies and their reports for a patient. First choose which patient.'],
      tabs: 'Type of study',
      tabsBody: 'Switch between Radiology, Ultra sonography, Echocardiography and MRI & CT scan. Each has its own form and its own list of past records.',
      form: 'Study and report',
      formBody: 'Fill in the study details for the chosen type, such as region, lesion location or echo measurements. Then write the techniques, finding, interpretation and comment.',
      extra: {
        target: 'dept-bodymap',
        title: 'Body map',
        body: 'On the Radiology and Ultra sonography tabs, tap the body regions the study covers, on the drawing or in the list beside it. Tap again to clear one.',
      },
    }),
  },

  'dept-laboratory': {
    auto: false,   // starts when a patient's record opens (DeptRecord / InternalMedicine)
    title: 'Laboratory',
    steps: deptSteps({
      intro: ['Tests and results', 'Record lab results for a patient and keep a dated history of every test. First choose which patient.'],
      tabs: 'Type of test',
      tabsBody: 'Each tab is one kind of test, such as Blood test, Urinalysis, Hormone result or PCR. Every tab keeps its own results and history.',
      form: 'Result fields',
      formBody: 'Enter the measured values. Many fields show the normal range beside the name. Notes and interpretation boxes are at the bottom of the test.',
      extra: {
        target: 'dept-antibiogram',
        title: 'Antibiogram',
        body: 'On the Culture & antibiogram tab, mark each antibiotic as S (sensitive), I (intermediate) or R (resistant).',
      },
    }),
  },

  'dept-dental': {
    auto: false,   // starts when a patient's record opens (DeptRecord / InternalMedicine)
    title: 'Dental',
    steps: deptSteps({
      intro: ['Dental exams', 'Record dental exams, charting and treatments for a patient. First choose which patient.'],
      form: 'Dental exam',
      formBody: 'Note the chief complaint and operator, choose the periodontal grade, calculus, gingivitis and malocclusion, then write the findings, procedure and treatment.',
      extra: {
        target: 'dept-dentalchart',
        title: 'Dental chart',
        body: 'Pick a status such as Missing or Extracted, then tap teeth to mark them. Tap a marked tooth again to clear it. The chart fits dogs and cats.',
      },
    }),
  },

  'pet-shop': {
    title: 'Pet shop',
    steps: [
      {
        title: 'Pet shop orders',
        body: 'Record what you sell in the shop and track which orders are paid and shipped.',
      },
      {
        target: 'page-actions',
        title: 'New order',
        body: 'Record a new sale with the customer, the products and the payment details.',
      },
      {
        target: 'shop-search',
        title: 'Search orders',
        body: 'Type a customer name, phone number, pet or product name to narrow the list.',
      },
      {
        target: 'shop-filter',
        title: 'Filter orders',
        body: 'Show All orders, only Unpaid ones, those still waiting To ship, or only Paid ones.',
      },
      {
        target: 'shop-table',
        title: 'Your orders',
        body: 'Date, customer, items, total, payment and shipping status for each order. Click an order to edit it.',
      },
    ],
  },

  'shop-order-form': {
    title: 'New order',
    steps: [
      {
        target: 'shop-customer',
        title: 'Customer',
        body: 'Only the name is required. Phone, email, pet, address, date and time are optional.',
      },
      {
        target: 'shop-products',
        title: 'Products',
        body: 'Type each product’s name, quantity, cost and selling price. “Add product” gives another line, and the line total is worked out for you.',
      },
      {
        target: 'shop-adjust',
        title: 'Shipping and discount',
        body: 'Add the Shipping charge, any Discount, and a Loss / write-off amount. These change the total and the profit.',
      },
      {
        target: 'shop-status',
        title: 'Order status',
        body: 'Tap Wholesale, Paid or Shipped to switch each on or off. You can change them later when the order is edited.',
      },
      {
        target: 'shop-totals',
        title: 'Totals and profit',
        body: 'See the subtotal and total for the customer, and your profit: selling price minus cost, less discount and loss.',
      },
      {
        target: 'modal-footer',
        title: 'Create the order',
        body: 'Press Create order to save it. The button works once the customer’s name is filled in.',
      },
    ],
  },
}

export const routes = [
  [/^\/departments\/internal\/?$/, 'internal-medicine'],
  [/^\/departments\/surgery\/?$/, 'dept-surgery'],
  [/^\/departments\/radiology\/?$/, 'dept-radiology'],
  [/^\/departments\/laboratory\/?$/, 'dept-laboratory'],
  [/^\/departments\/dental\/?$/, 'dept-dental'],
  [/^\/departments\/pet-shop\/?$/, 'pet-shop'],
]

export const fa = {
  'Consultations and records': 'ویزیت و پرونده‌ها',
  'Write the medical record of a visit: symptoms, diagnosis, prescriptions and follow-up for one patient. First choose which patient.':
    'پروندهٔ پزشکی یک ویزیت را بنویسید: علائم، تشخیص، نسخه‌ها و پیگیری برای یک بیمار. ابتدا بیمار را انتخاب کنید.',
  'Choose the patient': 'انتخاب بیمار',
  'Search by pet, owner, phone or file number, or pick a recently added patient. Once a record is open, “Change patient” in the page header switches to another animal.':
    'بر اساس نام حیوان، صاحب، تلفن یا شمارهٔ پرونده جست‌وجو کنید یا یکی از بیماران اخیراً افزوده‌شده را انتخاب کنید. وقتی پرونده باز است، «تغییر بیمار» در بالای صفحه شما را به حیوان دیگری می‌برد.',
  'Past records': 'پرونده‌های قبلی',
  'Earlier visits of this patient, newest first, with the diagnosis under each date. Click one to review or edit it.':
    'ویزیت‌های قبلی این بیمار، از جدیدترین، با تشخیص زیر هر تاریخ. برای مرور یا ویرایش روی یکی کلیک کنید.',
  'Every saved record of this patient in this section, newest first. Click one to review or edit it.':
    'همهٔ پرونده‌های ذخیره‌شدهٔ این بیمار در این بخش، از جدیدترین. برای مرور یا ویرایش روی یکی کلیک کنید.',
  'Visit date': 'تاریخ ویزیت',
  'Set the date of the visit. Press “New” to start a fresh record instead of editing the opened one.':
    'تاریخ ویزیت را تعیین کنید. برای شروعِ پروندهٔ تازه به‌جای ویرایشِ پروندهٔ باز، «جدید» را بزنید.',
  'Tap every symptom the patient shows; selected ones are highlighted. Tap again to remove it.':
    'روی هر علامتی که بیمار دارد بزنید؛ موارد انتخاب‌شده پررنگ می‌شوند. برای برداشتن دوباره بزنید.',
  'Write your diagnosis in your own words.': 'تشخیص خود را با کلمات خودتان بنویسید.',
  'Prescriptions and follow-up': 'نسخه‌ها و پیگیری',
  'Choose a drug, then fill in dosage, frequency and duration; “Add” gives another line. Under Follow-up, set when the patient should come back.':
    'یک دارو انتخاب کنید و دوز، دفعات و مدت را بنویسید؛ «افزودن» یک ردیف دیگر می‌دهد. زیر «پیگیری» مشخص کنید بیمار کی برگردد.',
  'Services and consumables': 'خدمات و مصرفی‌ها',
  'Pick the services performed and the consumables used. Change the quantity with the + and − buttons, or remove a line with the × button.':
    'خدمات انجام‌شده و مصرفی‌های استفاده‌شده را انتخاب کنید. تعداد را با دکمه‌های + و − تغییر دهید یا یک ردیف را با × حذف کنید.',
  'Save the record': 'ذخیرهٔ پرونده',
  'Press Save record to store it. Saving again on an opened record updates it; Delete removes it.':
    'برای ذخیره «ذخیرهٔ پرونده» را بزنید. ذخیرهٔ دوباره روی پروندهٔ باز، آن را به‌روز می‌کند؛ «حذف» آن را پاک می‌کند.',

  'Date, new and templates': 'تاریخ، جدید و قالب‌ها',
  'Set the date and time. “New” starts an empty record; “Apply template…” fills the form from a saved template, and the bookmark button saves the current form as one.':
    'تاریخ و زمان را تعیین کنید. «جدید» پروندهٔ خالی شروع می‌کند؛ «اعمال قالب…» فرم را از یک قالبِ ذخیره‌شده پر می‌کند و دکمهٔ نشانک، فرمِ فعلی را به‌عنوان قالب ذخیره می‌کند.',

  'Surgical procedures': 'اعمال جراحی',
  'Record operations, operation notes and post-op care for a patient. First choose which patient.':
    'عمل‌ها، یادداشت‌های عمل و مراقبت‌های پس از عمل را برای یک بیمار ثبت کنید. ابتدا بیمار را انتخاب کنید.',
  'Operation record': 'پروندهٔ عمل',
  'Start with weight, temperature and the follow-up dates, then write the history, clinical finding, surgery description, result, note, prescription and reason.':
    'با وزن، دما و تاریخ‌های پیگیری شروع کنید؛ سپس سابقه، یافتهٔ بالینی، شرح عمل، نتیجه، یادداشت، نسخه و دلیل را بنویسید.',

  'Imaging reports': 'گزارش‌های تصویربرداری',
  'Record imaging studies and their reports for a patient. First choose which patient.':
    'مطالعات تصویربرداری و گزارش آن‌ها را برای یک بیمار ثبت کنید. ابتدا بیمار را انتخاب کنید.',
  'Type of study': 'نوع بررسی',
  'Switch between Radiology, Ultra sonography, Echocardiography and MRI & CT scan. Each has its own form and its own list of past records.':
    'بین «Radiology»، «Ultra sonography»، «Echocardiography» و «MRI & CT scan» جابه‌جا شوید. هرکدام فرم و فهرست پرونده‌های قبلیِ خودش را دارد.',
  'Study and report': 'بررسی و گزارش',
  'Fill in the study details for the chosen type, such as region, lesion location or echo measurements. Then write the techniques, finding, interpretation and comment.':
    'جزئیات بررسی را برای نوع انتخاب‌شده پر کنید، مثل ناحیه، محل ضایعه یا اندازه‌های اکو. سپس تکنیک‌ها، یافته، تفسیر و توضیح را بنویسید.',
  'On the Radiology and Ultra sonography tabs, tap the body regions the study covers, on the drawing or in the list beside it. Tap again to clear one.':
    'در تب‌های «Radiology» و «Ultra sonography»، ناحیه‌هایی از بدن را که بررسی شامل آن‌هاست روی نقشه یا در فهرست کنار آن بزنید. برای برداشتن دوباره بزنید.',

  'Tests and results': 'آزمایش‌ها و نتایج',
  'Record lab results for a patient and keep a dated history of every test. First choose which patient.':
    'نتایج آزمایشگاه را برای یک بیمار ثبت کنید و تاریخچهٔ تاریخ‌دارِ هر آزمایش را نگه دارید. ابتدا بیمار را انتخاب کنید.',
  'Type of test': 'نوع آزمایش',
  'Each tab is one kind of test, such as Blood test, Urinalysis, Hormone result or PCR. Every tab keeps its own results and history.':
    'هر تب یک نوع آزمایش است، مثل «Blood test»، «Urinalysis»، «Hormone result» یا «PCR». هر تب نتایج و تاریخچهٔ خودش را دارد.',
  'Result fields': 'فیلدهای نتیجه',
  'Enter the measured values. Many fields show the normal range beside the name. Notes and interpretation boxes are at the bottom of the test.':
    'مقادیر اندازه‌گیری‌شده را وارد کنید. بسیاری از فیلدها محدودهٔ نرمال را کنار نام نشان می‌دهند. کادرهای یادداشت و تفسیر پایین آزمایش هستند.',
  'On the Culture & antibiogram tab, mark each antibiotic as S (sensitive), I (intermediate) or R (resistant).':
    'در تب «Culture & antibiogram»، هر آنتی‌بیوتیک را با S (حساس)، I (نیمه‌حساس) یا R (مقاوم) علامت بزنید.',

  'Dental exams': 'معاینات دندان',
  'Record dental exams, charting and treatments for a patient. First choose which patient.':
    'معاینات دندان، چارت و درمان‌ها را برای یک بیمار ثبت کنید. ابتدا بیمار را انتخاب کنید.',
  'Dental exam': 'معاینهٔ دندان',
  'Note the chief complaint and operator, choose the periodontal grade, calculus, gingivitis and malocclusion, then write the findings, procedure and treatment.':
    'شکایت اصلی و اپراتور را بنویسید، درجهٔ پریودنتال، جرم، التهاب لثه و ناهنجاریِ بسته‌شدن دندان‌ها را انتخاب کنید، سپس یافته‌ها، روش انجام‌شده و درمان را بنویسید.',
  'Pick a status such as Missing or Extracted, then tap teeth to mark them. Tap a marked tooth again to clear it. The chart fits dogs and cats.':
    'یک وضعیت مثل «غایب» یا «کشیده‌شده» را انتخاب کنید و روی دندان‌ها بزنید تا علامت بخورند. برای پاک‌کردن، دوباره روی دندانِ علامت‌خورده بزنید. چارت برای سگ و گربه مناسب است.',

  'Pet shop orders': 'سفارش‌های پت‌شاپ',
  'Record what you sell in the shop and track which orders are paid and shipped.':
    'فروش‌های فروشگاه را ثبت کنید و پیگیری کنید کدام سفارش‌ها پرداخت و ارسال شده‌اند.',
  'Record a new sale with the customer, the products and the payment details.':
    'یک فروش تازه را با مشتری، کالاها و جزئیات پرداخت ثبت کنید.',
  'Search orders': 'جست‌وجوی سفارش‌ها',
  'Type a customer name, phone number, pet or product name to narrow the list.':
    'نام مشتری، شمارهٔ تلفن، نام حیوان یا نام کالا را بنویسید تا فهرست محدود شود.',
  'Filter orders': 'فیلتر سفارش‌ها',
  'Show All orders, only Unpaid ones, those still waiting To ship, or only Paid ones.':
    'همهٔ سفارش‌ها، فقط پرداخت‌نشده‌ها، آن‌هایی که هنوز در انتظار ارسال‌اند، یا فقط پرداخت‌شده‌ها را نشان دهید.',
  'Your orders': 'سفارش‌های شما',
  'Date, customer, items, total, payment and shipping status for each order. Click an order to edit it.':
    'تاریخ، مشتری، تعداد اقلام، جمع کل و وضعیت پرداخت و ارسال هر سفارش. برای ویرایش روی سفارش کلیک کنید.',

  'Only the name is required. Phone, email, pet, address, date and time are optional.':
    'فقط نام الزامی است. تلفن، ایمیل، حیوان، نشانی، تاریخ و زمان اختیاری‌اند.',
  'Type each product’s name, quantity, cost and selling price. “Add product” gives another line, and the line total is worked out for you.':
    'نام، تعداد، قیمت خرید و قیمت فروش هر کالا را بنویسید. «افزودن کالا» یک ردیف دیگر می‌دهد و جمع هر ردیف خودکار حساب می‌شود.',
  'Shipping and discount': 'ارسال و تخفیف',
  'Add the Shipping charge, any Discount, and a Loss / write-off amount. These change the total and the profit.':
    'هزینهٔ «ارسال»، «تخفیف» و مبلغ «ضرر / اسقاط» را وارد کنید. این‌ها جمع کل و سود را تغییر می‌دهند.',
  'Order status': 'وضعیت سفارش',
  'Tap Wholesale, Paid or Shipped to switch each on or off. You can change them later when the order is edited.':
    'روی «عمده»، «پرداخت‌شده» یا «ارسال‌شده» بزنید تا روشن یا خاموش شوند. بعداً هم هنگام ویرایشِ سفارش می‌توانید آن‌ها را عوض کنید.',
  'Totals and profit': 'جمع‌ها و سود',
  'See the subtotal and total for the customer, and your profit: selling price minus cost, less discount and loss.':
    'جمع جزء و جمع کل مشتری و سود خودتان را ببینید: قیمت فروش منهای قیمت خرید، منهای تخفیف و ضرر.',
  'Create the order': 'ایجاد سفارش',
  'Press Create order to save it. The button works once the customer’s name is filled in.':
    'برای ذخیره «ایجاد سفارش» را بزنید. این دکمه وقتی نام مشتری پر شود فعال می‌شود.',
}

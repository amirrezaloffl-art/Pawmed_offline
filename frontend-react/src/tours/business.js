// Tutorials: billing, cash desk, inventory, purchasing, controlled drugs.
export const tours = {
  billing: {
    title: 'Billing',
    steps: [
      {
        title: 'Invoices and estimates',
        body: 'Bill patients for services and products, and see who still owes money. The line under the title shows how much is outstanding.',
      },
      {
        target: 'page-actions',
        title: 'Switch and create',
        body: 'Use “Invoices” and “Estimates” to switch lists. “New invoice” bills a patient; on the Estimates list the button becomes “New estimate”.',
      },
      {
        target: 'billing-filters',
        title: 'Search and filter',
        body: 'Search by invoice number, patient or owner, then narrow the list to Unpaid, Partial or Paid invoices.',
      },
      {
        target: 'billing-table',
        title: 'Open an invoice',
        body: 'Click an invoice to see its items, record payments, print it or view its history. A balance in orange means money is still due.',
      },
    ],
  },

  'invoice-form': {
    title: 'New invoice',
    steps: [
      {
        target: 'billing-patient',
        title: 'Patient and date',
        body: 'Choose the patient — the owner is picked up automatically. The date is today unless you change it.',
      },
      {
        target: 'billing-lines',
        title: 'What you charge for',
        body: 'Pick services and products from the “+ Add service…” and “+ Add consumable…” menus. Prices come from your lists; change the quantity on each line.',
      },
      {
        target: 'billing-payment',
        title: 'Discount and payment',
        body: 'Optionally apply a fixed or percent discount, name the attending vet, and enter any amount “Paid now” with its payment method.',
      },
      {
        target: 'billing-totals',
        title: 'Check the totals',
        body: 'Subtotal, discount, grand total, paid and balance update as you type. The status becomes Unpaid, Partial or Paid by itself.',
      },
      {
        target: 'modal-footer',
        title: 'Create the invoice',
        body: 'Press “Create invoice” to save. Later payments are recorded by opening the invoice.',
      },
    ],
  },

  'cash-desk': {
    title: 'Cash desk',
    steps: [
      {
        title: 'The day’s takings',
        body: 'See everything paid at the clinic on a given day, split by payment method, and count the till at closing time.',
      },
      {
        target: 'page-actions',
        title: 'Deposit, report, close',
        body: '“Owner deposit” records money paid in advance. “Day report” prints the day’s summary. “Close day” saves your cash count.',
      },
      {
        target: 'cashdesk-tabs',
        title: 'Pick a day',
        body: 'Choose a date on the Day tab to review it, or open “Closed days” to see past cash counts and any differences.',
      },
      {
        target: 'cashdesk-metrics',
        title: 'Takings by method',
        body: 'Total takings and the amount received as cash, card, bank transfer or other for the selected day.',
      },
      {
        target: 'cashdesk-payments',
        title: 'Every payment',
        body: 'Each payment with its time, invoice, owner, method and who recorded it. Refunds show as negative amounts.',
      },
    ],
  },

  inventory: {
    title: 'Inventory',
    steps: [
      {
        title: 'Your stock',
        body: 'All medicines, products and consumables with quantity, price, supplier and expiry date. The line under the title counts items that are low or expiring.',
      },
      {
        target: 'page-actions',
        title: 'Manage stock',
        body: '“Add item” creates a new stock item. “Categories” organises items, and “Purchasing” opens supplier orders.',
      },
      {
        target: 'inventory-filters',
        title: 'Search and filter',
        body: 'Search by item or supplier name, or show a single category.',
      },
      {
        target: 'inventory-table',
        title: 'Check and edit items',
        body: 'Items marked “Low” are at or below the reorder level, and expiring dates are highlighted. Click an item to edit it and see its stock history.',
      },
    ],
  },

  purchasing: {
    title: 'Purchasing',
    steps: [
      {
        title: 'Buying stock',
        body: 'Order from suppliers, receive deliveries into inventory and count what is really on the shelf.',
      },
      {
        target: 'page-actions',
        title: 'Create something new',
        body: 'The button depends on the tab: “New purchase order” on Orders, or “New supplier” on Suppliers.',
      },
      {
        target: 'purchasing-tabs',
        title: 'Four working areas',
        body: '“Orders” tracks purchase orders. “Reorder” suggests what is running low. “Suppliers” holds contacts. “Stock-take” compares counted and expected quantities.',
      },
    ],
  },

  'purchase-order': {
    title: 'New purchase order',
    steps: [
      {
        target: 'purchasing-po-header',
        title: 'Supplier and delivery',
        body: 'Pick the supplier and, if you know it, the expected delivery date.',
      },
      {
        target: 'purchasing-po-lines',
        title: 'Items to order',
        body: 'Use “Add item” to choose stock items, then set quantity and unit cost. The order total is shown at the bottom.',
      },
      {
        target: 'modal-footer',
        title: 'Save, order, receive',
        body: '“Save” keeps a draft. “Mark as ordered” sends it on, and “Receive” adds delivered items to your stock.',
      },
    ],
  },

  'controlled-drugs': {
    title: 'Controlled drugs',
    steps: [
      {
        title: 'The drug register',
        body: 'A permanent record of controlled drugs received, dispensed and wasted. Entries cannot be edited or deleted afterwards.',
      },
      {
        target: 'page-actions',
        title: 'Record and print',
        body: '“New entry” adds a register line. “Print register” prints what is currently shown.',
      },
      {
        target: 'controlled-balances',
        alt: 'controlled-register',
        title: 'Balance per drug',
        body: 'One card per drug with the quantity left. Click a card to show only that drug’s entries, and click it again to show all.',
      },
      {
        target: 'controlled-register',
        title: 'The register',
        body: 'Every entry with date, drug, quantity, patient, who recorded it and the witness. Click a heading to sort.',
      },
    ],
  },
}

export const routes = [
  [/^\/billing\/?$/, 'billing'],
  [/^\/cash-desk\/?$/, 'cash-desk'],
  [/^\/inventory\/?$/, 'inventory'],
  [/^\/purchasing\/?$/, 'purchasing'],
  [/^\/controlled-drugs\/?$/, 'controlled-drugs'],
]

export const fa = {
  // billing
  'Invoices and estimates': 'فاکتورها و پیش‌فاکتورها',
  'Bill patients for services and products, and see who still owes money. The line under the title shows how much is outstanding.':
    'برای خدمات و محصولات از بیماران صورت‌حساب بزنید و ببینید چه کسی هنوز بدهکار است. خط زیر عنوان مبلغ باقی‌مانده را نشان می‌دهد.',
  'Switch and create': 'تغییر نما و ایجاد',
  'Use “Invoices” and “Estimates” to switch lists. “New invoice” bills a patient; on the Estimates list the button becomes “New estimate”.':
    'با «فاکتورها» و «پیش‌فاکتورها» بین فهرست‌ها جابه‌جا شوید. «فاکتور جدید» برای بیمار صورت‌حساب می‌زند؛ در فهرست پیش‌فاکتورها این دکمه «پیش‌فاکتور جدید» می‌شود.',
  'Search and filter': 'جست‌وجو و فیلتر',
  'Search by invoice number, patient or owner, then narrow the list to Unpaid, Partial or Paid invoices.':
    'بر اساس شماره فاکتور، بیمار یا صاحب جست‌وجو کنید و فهرست را به فاکتورهای پرداخت‌نشده، بخشی یا پرداخت‌شده محدود کنید.',
  'Open an invoice': 'باز کردن فاکتور',
  'Click an invoice to see its items, record payments, print it or view its history. A balance in orange means money is still due.':
    'روی یک فاکتور کلیک کنید تا اقلام آن را ببینید، پرداخت ثبت کنید، چاپ کنید یا تاریخچه‌اش را ببینید. مانده نارنجی یعنی هنوز مبلغی باقی است.',

  // invoice form
  'New invoice': 'فاکتور جدید',
  'Patient and date': 'بیمار و تاریخ',
  'Choose the patient — the owner is picked up automatically. The date is today unless you change it.':
    'بیمار را انتخاب کنید؛ صاحب او خودکار تعیین می‌شود. تاریخ همان امروز است مگر آن را تغییر دهید.',
  'What you charge for': 'موارد صورت‌حساب',
  'Pick services and products from the “+ Add service…” and “+ Add consumable…” menus. Prices come from your lists; change the quantity on each line.':
    'خدمات و محصولات را از منوهای «+ Add service…» و «+ Add consumable…» انتخاب کنید. قیمت‌ها از فهرست شما می‌آیند؛ تعداد هر ردیف را تغییر دهید.',
  'Discount and payment': 'تخفیف و پرداخت',
  'Optionally apply a fixed or percent discount, name the attending vet, and enter any amount “Paid now” with its payment method.':
    'در صورت نیاز تخفیف ثابت یا درصدی بدهید، دامپزشک معالج را بنویسید و مبلغ «پرداخت الان» را با روش پرداخت وارد کنید.',
  'Check the totals': 'بررسی جمع‌ها',
  'Subtotal, discount, grand total, paid and balance update as you type. The status becomes Unpaid, Partial or Paid by itself.':
    'جمع جزء، تخفیف، جمع کل، پرداختی و مانده همزمان با تایپ به‌روز می‌شوند. وضعیت خودکار پرداخت‌نشده، بخشی یا پرداخت‌شده می‌شود.',
  'Create the invoice': 'ایجاد فاکتور',
  'Press “Create invoice” to save. Later payments are recorded by opening the invoice.':
    'برای ذخیره «ایجاد فاکتور» را بزنید. پرداخت‌های بعدی با باز کردن فاکتور ثبت می‌شوند.',

  // cash desk
  'The day’s takings': 'دریافتی‌های روز',
  'See everything paid at the clinic on a given day, split by payment method, and count the till at closing time.':
    'همه پرداخت‌های کلینیک در یک روز را به تفکیک روش پرداخت ببینید و هنگام بستن، صندوق را بشمارید.',
  'Deposit, report, close': 'پیش‌پرداخت، گزارش، بستن',
  '“Owner deposit” records money paid in advance. “Day report” prints the day’s summary. “Close day” saves your cash count.':
    '«پیش‌پرداخت صاحب» پولی را که از قبل پرداخت شده ثبت می‌کند. «گزارش روز» خلاصه روز را چاپ می‌کند. «بستن روز» شمارش نقدی شما را ذخیره می‌کند.',
  'Pick a day': 'انتخاب روز',
  'Choose a date on the Day tab to review it, or open “Closed days” to see past cash counts and any differences.':
    'در زبانه «روز» تاریخی را برای بررسی انتخاب کنید یا «روزهای بسته‌شده» را باز کنید تا شمارش‌های قبلی و اختلاف‌ها را ببینید.',
  'Takings by method': 'دریافتی به تفکیک روش',
  'Total takings and the amount received as cash, card, bank transfer or other for the selected day.':
    'جمع دریافتی و مبلغ دریافتی به‌صورت نقد، کارت، انتقال بانکی یا سایر روش‌ها در روز انتخاب‌شده.',
  'Every payment': 'همه پرداخت‌ها',
  'Each payment with its time, invoice, owner, method and who recorded it. Refunds show as negative amounts.':
    'هر پرداخت با زمان، فاکتور، صاحب، روش و ثبت‌کننده‌اش. بازپرداخت‌ها به‌صورت مبلغ منفی نمایش داده می‌شوند.',

  // inventory
  'Your stock': 'موجودی شما',
  'All medicines, products and consumables with quantity, price, supplier and expiry date. The line under the title counts items that are low or expiring.':
    'همه داروها، محصولات و مواد مصرفی با تعداد، قیمت، تأمین‌کننده و تاریخ انقضا. خط زیر عنوان تعداد اقلام کم‌موجود یا نزدیک به انقضا را نشان می‌دهد.',
  'Manage stock': 'مدیریت موجودی',
  '“Add item” creates a new stock item. “Categories” organises items, and “Purchasing” opens supplier orders.':
    '«افزودن قلم» یک قلم جدید به انبار اضافه می‌کند. «دسته‌بندی‌ها» اقلام را سازمان می‌دهد و «خرید» سفارش‌های تأمین‌کنندگان را باز می‌کند.',
  'Search by item or supplier name, or show a single category.':
    'بر اساس نام قلم یا تأمین‌کننده جست‌وجو کنید یا فقط یک دسته را نمایش دهید.',
  'Check and edit items': 'بررسی و ویرایش اقلام',
  'Items marked “Low” are at or below the reorder level, and expiring dates are highlighted. Click an item to edit it and see its stock history.':
    'اقلام دارای نشان «کم» در سطح سفارش مجدد یا پایین‌تر هستند و تاریخ‌های نزدیک به انقضا پررنگ می‌شوند. روی یک قلم کلیک کنید تا آن را ویرایش کنید و تاریخچه موجودی‌اش را ببینید.',

  // purchasing
  'Buying stock': 'خرید موجودی',
  'Order from suppliers, receive deliveries into inventory and count what is really on the shelf.':
    'از تأمین‌کنندگان سفارش دهید، محموله‌ها را به انبار وارد کنید و آنچه واقعاً در قفسه است بشمارید.',
  'Create something new': 'ایجاد مورد جدید',
  'The button depends on the tab: “New purchase order” on Orders, or “New supplier” on Suppliers.':
    'دکمه به زبانه بستگی دارد: «سفارش خرید جدید» در سفارش‌ها یا «تأمین‌کننده جدید» در تأمین‌کنندگان.',
  'Four working areas': 'چهار بخش کاری',
  '“Orders” tracks purchase orders. “Reorder” suggests what is running low. “Suppliers” holds contacts. “Stock-take” compares counted and expected quantities.':
    '«سفارش‌ها» سفارش‌های خرید را پیگیری می‌کند. «سفارش مجدد» اقلام رو به اتمام را پیشنهاد می‌دهد. «تأمین‌کنندگان» اطلاعات تماس را نگه می‌دارد. «انبارگردانی» تعداد شمارش‌شده و مورد انتظار را مقایسه می‌کند.',

  // purchase order form
  'New purchase order': 'سفارش خرید جدید',
  'Supplier and delivery': 'تأمین‌کننده و تحویل',
  'Pick the supplier and, if you know it, the expected delivery date.':
    'تأمین‌کننده و در صورت اطلاع، تاریخ تحویل مورد انتظار را انتخاب کنید.',
  'Items to order': 'اقلام سفارش',
  'Use “Add item” to choose stock items, then set quantity and unit cost. The order total is shown at the bottom.':
    'با «افزودن قلم» اقلام انبار را انتخاب کنید و سپس تعداد و هزینه واحد را تعیین کنید. جمع سفارش پایین نمایش داده می‌شود.',
  'Save, order, receive': 'ذخیره، سفارش، دریافت',
  '“Save” keeps a draft. “Mark as ordered” sends it on, and “Receive” adds delivered items to your stock.':
    '«ذخیره» پیش‌نویس را نگه می‌دارد. «ثبت به‌عنوان سفارش‌داده‌شده» سفارش را ثبت می‌کند و «دریافت» اقلام تحویل‌شده را به انبار اضافه می‌کند.',

  // controlled drugs
  'The drug register': 'دفتر داروها',
  'A permanent record of controlled drugs received, dispensed and wasted. Entries cannot be edited or deleted afterwards.':
    'سابقه دائمی داروهای کنترل‌شده‌ای که دریافت، مصرف یا دور ریخته شده‌اند. ردیف‌ها بعداً قابل ویرایش یا حذف نیستند.',
  'Record and print': 'ثبت و چاپ',
  '“New entry” adds a register line. “Print register” prints what is currently shown.':
    '«ردیف جدید» یک خط به دفتر اضافه می‌کند. «چاپ دفتر» آنچه را اکنون نمایش داده می‌شود چاپ می‌کند.',
  'Balance per drug': 'موجودی هر دارو',
  'One card per drug with the quantity left. Click a card to show only that drug’s entries, and click it again to show all.':
    'برای هر دارو یک کارت با مقدار باقی‌مانده. روی کارت کلیک کنید تا فقط ردیف‌های همان دارو نمایش داده شود و دوباره کلیک کنید تا همه نمایش داده شوند.',
  'The register': 'دفتر ثبت',
  'Every entry with date, drug, quantity, patient, who recorded it and the witness. Click a heading to sort.':
    'هر ردیف با تاریخ، دارو، مقدار، بیمار، ثبت‌کننده و شاهد. برای مرتب‌سازی روی عنوان ستون کلیک کنید.',
}

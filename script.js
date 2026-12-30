const phone = '201043646643';
const orderEmail = 'capyyy.eg2006@gmail.com';

// EmailJS values from emailjs.com.
// templateId emails the order to us; customerTemplateId emails the customer.
// While they are empty, orders go through WhatsApp only.
const EMAILJS = {
  serviceId: 'capyyy',
  templateId: 'template_kdzy3yd',
  customerTemplateId: 'template_vcqlnrt',
  publicKey: 'B_mIUm6xfpFIIU3i5'
};
const emailReady = Boolean(EMAILJS.serviceId && EMAILJS.templateId && EMAILJS.publicKey);

async function sendEmail(templateId, params) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        service_id: EMAILJS.serviceId,
        template_id: templateId,
        user_id: EMAILJS.publicKey,
        template_params: params
      })
    });
    if (!res.ok) throw new Error(`EmailJS ${res.status}: ${await res.text()}`);
  } finally {
    clearTimeout(timer);
  }
}

// Every order is also added as a row in the "CAPYYY Orders Sheet" Google Sheet,
// through the "CAPYYY Orders" Google Form in the CAPYYY account.
const ORDER_SHEET = {
  url: 'https://docs.google.com/forms/d/e/1FAIpQLScQw7ageI9KYJsuLgC2_itMqKnP7kXh6m2_rI9SKKxjFpPQXw/formResponse',
  fields: {
    order: 'entry.1721461814',
    name: 'entry.1226012757',
    phone: 'entry.412909412',
    email: 'entry.1913954259',
    items: 'entry.2042459818',
    quantity: 'entry.290360025',
    products: 'entry.289301106',
    shipping: 'entry.518037124',
    total: 'entry.381367186',
    governorate: 'entry.1701070490',
    address: 'entry.2021926802',
    payment: 'entry.187426760',
    notes: 'entry.1308881518',
    sentBy: 'entry.1609328442'
  }
};

// The sheet is a copy of the order, so a problem here must not stop the order.
function addToSheet(row) {
  const body = new URLSearchParams();
  Object.entries(ORDER_SHEET.fields).forEach(([key, entry]) => body.append(entry, String(row[key] ?? '')));
  return fetch(ORDER_SHEET.url, { method: 'POST', mode: 'no-cors', keepalive: true, body })
    .catch((error) => console.error('CAPYYY sheet error:', error));
}

const unitPrice = 300;
const cart = [];
const $ = (id) => document.getElementById(id);
const toast = $('toast');
const cartDrawer = $('cartDrawer');
const cartOverlay = $('cartOverlay');
const cartItems = $('cartItems');
const cartCount = $('cartCount');
const cartTotal = $('cartTotal');
const emptyCart = $('emptyCart');
const checkoutModal = $('checkoutModal');
const checkoutForm = $('checkoutForm');
const governorate = $('governorate');

let toastTimer;
function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 4000);
}

const productsTotal = () => cart.reduce((s, i) => s + i.qty * unitPrice, 0);

// Shipping price comes from the selected governorate's data-ship attribute.
// null = no governorate chosen yet; 0 = "Other", price confirmed by phone.
function shippingCost() {
  const opt = governorate.selectedOptions[0];
  if (!opt || !opt.value) return null;
  return Number(opt.dataset.ship);
}

function renderSummary() {
  const products = productsTotal();
  const ship = shippingCost();
  $('sumProducts').textContent = `${products} EGP`;
  if (ship === null) {
    $('sumShipping').textContent = 'Choose governorate';
    $('sumTotal').textContent = `${products} EGP`;
  } else if (ship === 0) {
    $('sumShipping').textContent = 'Confirmed by phone';
    $('sumTotal').textContent = `${products} EGP + shipping`;
  } else {
    $('sumShipping').textContent = `${ship} EGP`;
    $('sumTotal').textContent = `${products + ship} EGP`;
  }
}

function openCart() {
  cartDrawer.classList.add('open');
  cartOverlay.classList.add('show');
  document.body.classList.add('no-scroll');
}

function closeCart() {
  cartDrawer.classList.remove('open');
  cartOverlay.classList.remove('show');
  if (!checkoutModal.classList.contains('show')) document.body.classList.remove('no-scroll');
}

// Remember the cart if the customer refreshes or comes back later.
const CART_KEY = 'capyyy-cart';
function saveCart() {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(cart.map(({ color, qty }) => ({ color, qty }))));
  } catch (error) { /* storage is blocked: the cart still works */ }
}
function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_KEY)) || [];
    document.querySelectorAll('.product-card').forEach((card) => {
      const { name, color } = card.dataset;
      const item = saved.find((i) => i.color === color);
      const qty = item ? Math.floor(Number(item.qty)) : 0;
      if (qty > 0) cart.push({ name, color, image: card.querySelector('img').getAttribute('src'), qty });
    });
  } catch (error) { /* ignore a broken saved cart */ }
}

function renderCart() {
  saveCart();
  const totalQty = cart.reduce((sum, item) => sum + item.qty, 0);
  cartCount.textContent = totalQty;
  cartTotal.textContent = `${productsTotal()} EGP`;
  emptyCart.hidden = cart.length > 0;
  cartItems.innerHTML = cart.map((item, index) => `
    <div class="cart-item">
      <img src="${item.image}" alt="${item.name}">
      <div class="cart-item-copy">
        <h4>${item.name}</h4>
        <p>${item.color} · ${unitPrice} EGP</p>
        <div class="qty-controls">
          <button type="button" aria-label="Decrease quantity" onclick="changeQty(${index}, -1)">−</button>
          <span>${item.qty}</span>
          <button type="button" aria-label="Increase quantity" onclick="changeQty(${index}, 1)">+</button>
          <button class="remove-item" type="button" onclick="removeItem(${index})">Remove</button>
        </div>
      </div>
    </div>
  `).join('');
  renderSummary();
}

window.changeQty = function (index, delta) {
  cart[index].qty += delta;
  if (cart[index].qty <= 0) cart.splice(index, 1);
  renderCart();
};

window.removeItem = function (index) {
  cart.splice(index, 1);
  renderCart();
};

document.querySelectorAll('.order-btn').forEach((button) => {
  button.addEventListener('click', () => {
    const card = button.closest('.product-card');
    const { name, color } = card.dataset;
    const image = card.querySelector('img').getAttribute('src');
    const existing = cart.find((item) => item.color === color);
    if (existing) existing.qty += 1;
    else cart.push({ name, color, image, qty: 1 });
    renderCart();
    showToast(`${color} cap added to cart`);
    openCart();
  });
});

$('cartButton').addEventListener('click', openCart);
$('closeCart').addEventListener('click', closeCart);
cartOverlay.addEventListener('click', closeCart);
governorate.addEventListener('change', renderSummary);

function closeCheckout() {
  checkoutModal.classList.remove('show');
  document.body.classList.remove('no-scroll');
}

$('checkoutButton').addEventListener('click', () => {
  if (!cart.length) {
    showToast('Your cart is empty');
    return;
  }
  closeCart();
  toast.classList.remove('show');
  renderSummary();
  checkoutModal.classList.add('show');
  document.body.classList.add('no-scroll');
});

$('closeCheckout').addEventListener('click', closeCheckout);
checkoutModal.addEventListener('click', (e) => {
  if (e.target === checkoutModal) closeCheckout();
});

let sending = false;

async function handleOrder(e) {
  e.preventDefault();
  if (sending) return;
  const submitButton = checkoutForm.querySelector('.send-order');

  try {
    if (!cart.length) {
      showToast('Your cart is empty. Add a cap first.');
      return;
    }

    // Hidden field: people never see it, only spam bots fill it.
    if (checkoutForm.elements.namedItem('website').value) return;

    const labels = {
      name: 'Full name',
      customerPhone: 'Phone number',
      governorate: 'Governorate',
      area: 'Area',
      address: 'Full address',
      building: 'Building details'
    };

    checkoutForm.querySelectorAll('.invalid').forEach((el) => el.classList.remove('invalid'));
    let problem = null;

    for (const key of Object.keys(labels)) {
      const field = checkoutForm.elements.namedItem(key);
      if (!field) {
        showToast(`Form error: ${labels[key]} field is missing. Please refresh the page.`);
        return;
      }
      let value = String(field.value || '').trim();
      let bad = !value;
      let hint = 'is required';

      if (key === 'customerPhone' && value) {
        value = value
          .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
          .replace(/[\s\-()]/g, '')
          .replace(/^(\+|00)?20(?=1)/, '0');
        field.value = value;
        bad = !/^01[0125][0-9]{8}$/.test(value);
        hint = 'must be 11 digits, like 01012345678';
      }

      if (bad) {
        field.classList.add('invalid');
        if (!problem) problem = { field, text: `${labels[key]} ${hint}` };
      }
    }

    const emailField = checkoutForm.elements.namedItem('email');
    const customerEmail = emailField.value.trim();
    if (customerEmail && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(customerEmail)) {
      emailField.classList.add('invalid');
      if (!problem) problem = { field: emailField, text: 'Check your email, or leave it empty' };
    }

    if (problem) {
      showToast(problem.text);
      problem.field.scrollIntoView({ behavior: 'smooth', block: 'center' });
      problem.field.focus({ preventScroll: true });
      return;
    }

    const data = new FormData(checkoutForm);
    const products = productsTotal();
    const ship = shippingCost();
    const shipText = ship === 0 ? 'To be confirmed' : `${ship} EGP`;
    const totalText = ship === 0 ? `${products} EGP + shipping` : `${products + ship} EGP`;
    const ref = 'CPY-' + String(Date.now()).slice(-6);
    const customerName = String(data.get('name') || '').trim();
    const itemsText = cart.map((item, i) =>
      `${i + 1}. ${item.name}\nColor: ${item.color}\nQuantity: ${item.qty}\nSubtotal: ${item.qty * unitPrice} EGP`
    ).join('\n\n');

    const orderDetails =
`CAPYYY NEW ORDER (${ref})

ORDER DETAILS
${itemsText}

Products: ${products} EGP
Shipping (${data.get('governorate')}): ${shipText}
TOTAL: ${totalText}

CUSTOMER DETAILS
Name: ${customerName}
Phone: ${data.get('customerPhone')}
Email: ${customerEmail || 'None'}
Governorate: ${data.get('governorate')}
Area: ${data.get('area')}
Full Address: ${data.get('address')}
Building / Floor / Apartment: ${data.get('building')}
Payment Method: ${data.get('payment')}
Notes: ${data.get('notes') || 'None'}`;

    const whatsappUrl = `https://wa.me/${phone}?text=${encodeURIComponent(orderDetails)}`;
    sending = true;
    submitButton.disabled = true;

    let emailed = false;
    if (emailReady) {
      submitButton.textContent = 'Sending order…';
      try {
        await sendEmail(EMAILJS.templateId, {
          to_email: orderEmail,
          order_ref: ref,
          customer_name: customerName,
          customer_phone: data.get('customerPhone'),
          total: totalText,
          message: orderDetails
        });
        emailed = true;
      } catch (error) {
        console.error('CAPYYY email error:', error);
      }
    } else {
      // Open directly from the customer's click so browsers do not block it.
      window.open(whatsappUrl, '_blank');
    }

    addToSheet({
      order: ref,
      name: customerName,
      // Spaces keep the first 0 of the number in the sheet.
      phone: String(data.get('customerPhone')).replace(/^(\d{4})(\d{3})(\d{4})$/, '$1 $2 $3'),
      email: customerEmail,
      items: cart.map((item) => `${item.qty} x ${item.name}`).join('\n'),
      quantity: cart.reduce((sum, item) => sum + item.qty, 0),
      products,
      shipping: ship === 0 ? 'To be confirmed' : ship,
      total: products + ship,
      governorate: data.get('governorate'),
      address: [data.get('building'), data.get('address'), data.get('area')].join(', '),
      payment: data.get('payment'),
      notes: data.get('notes'),
      sentBy: emailed ? 'Email' : 'WhatsApp (check chat)'
    });

    if (emailed && customerEmail) {
      const summary =
`${itemsText}

Shipping (${data.get('governorate')}): ${shipText}
Total: ${totalText}
Payment: ${data.get('payment')}

Delivery to: ${data.get('building')}, ${data.get('address')}, ${data.get('area')}, ${data.get('governorate')}`;
      // EmailJS allows one email per second, so wait a little.
      // The order is already placed, so a problem here must not stop it.
      setTimeout(() => {
        sendEmail(EMAILJS.customerTemplateId, {
          email: customerEmail,
          order_ref: ref,
          customer_name: customerName,
          summary
        }).catch((error) => console.error('CAPYYY confirmation error:', error));
      }, 1500);
    }

    closeCheckout();
    showThanks({ ref, name: customerName, totalText, whatsappUrl, emailed, customerEmail });

    // Keep the cart until the order has really been received.
    if (emailed) {
      cart.length = 0;
      checkoutForm.reset();
      renderCart();
    }
  } catch (error) {
    showToast('Something went wrong. Please refresh the page and try again.');
    console.error('CAPYYY order error:', error);
  } finally {
    sending = false;
    submitButton.disabled = false;
    submitButton.textContent = 'Send order';
  }
}

checkoutForm.addEventListener('submit', handleOrder);
if (emailReady) {
  document.querySelector('.checkout-note').textContent = 'Your order is sent to us directly. We will contact you to confirm it.';
}

function showThanks({ ref, name, totalText, whatsappUrl, emailed, customerEmail }) {
  const first = String(name).trim().split(' ')[0];
  $('thanksIcon').textContent = emailed ? '✓' : '!';
  $('thanksTitle').textContent = emailed ? `Thank you, ${first}!` : `One last step, ${first}`;
  $('thanksText').textContent = emailed
    ? `We received your order. We will contact you soon to confirm it.${customerEmail ? ' A confirmation is on its way to your email. Check spam too.' : ''}`
    : 'Your order is not placed yet. Open WhatsApp and tap Send to place it.';
  $('thanksRef').textContent = `Order ${ref} · ${totalText}`;
  const wa = $('thanksWhatsapp');
  wa.href = whatsappUrl;
  wa.textContent = emailed ? 'Message us on WhatsApp' : 'Send order on WhatsApp';
  wa.classList.add('primary-wa');
  $('thanksModal').classList.add('show');
  document.body.classList.add('no-scroll');
}

$('closeThanks').addEventListener('click', () => {
  $('thanksModal').classList.remove('show');
  document.body.classList.remove('no-scroll');
});

checkoutForm.addEventListener('input', (e) => e.target.classList.remove('invalid'));
checkoutForm.addEventListener('change', (e) => e.target.classList.remove('invalid'));

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  closeCheckout();
  closeCart();
  $('thanksModal').classList.remove('show');
});

loadCart();
renderCart();

/**
 * form.js
 * Contact form handling with validation and submission to Google Apps Script.
 */

document.addEventListener('DOMContentLoaded', () => {
  setupDynamicFormObserver();
});

window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    const form = document.getElementById('contact-form');
    if (form) {
      form.dataset.initialized = 'false';
      if (form._submitHandler) {
        form.removeEventListener('submit', form._submitHandler);
        delete form._submitHandler;
      }
    }
    setupDynamicFormObserver();
  }
});

let formObserverSet = false;

function setupDynamicFormObserver() {
  const form = document.getElementById('contact-form');
  if (form && form.dataset.initialized !== 'true') {
    initFormValidation();
  }

  if (formObserverSet) return;
  formObserverSet = true;

  const observer = new MutationObserver(() => {
    const currentForm = document.getElementById('contact-form');
    if (currentForm && currentForm.dataset.initialized !== 'true') {
      initFormValidation();
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });
}

function initFormValidation() {
  const form = document.getElementById('contact-form');
  if (!form) return;

  if (form.dataset.initialized === 'true') return;
  form.dataset.initialized = 'true';

  const submitText = document.getElementById('submit-text');
  const submitSpinner = document.getElementById('submit-spinner');
  const successMsg = document.getElementById('form-success');

  if (form._submitHandler) {
    form.removeEventListener('submit', form._submitHandler);
  }

  const submitHandler = async (e) => {
    e.preventDefault();

    clearFormErrors(form);

    let isValid = true;
    const requiredFields = ['name', 'message', 'phone'];

    requiredFields.forEach(id => {
      const field = document.getElementById(id);
      if (!field) return;

      if (id === 'consent') {
        if (!field.checked) {
          showFieldError(field, 'You must consent to be contacted.');
          isValid = false;
        }
      } else if (!field.value.trim()) {
        showFieldError(field, getErrorMessage(id));
        isValid = false;
      } else if (id === 'phone' && !isValidPhone(field.value)) {
        showFieldError(field, 'Please enter a valid phone number.');
        isValid = false;
      }
    });

    if (!isValid) return;

    if (submitText) submitText.textContent = 'SENDING...';
    if (submitSpinner) submitSpinner.classList.remove('hidden');
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;

    const success = await sendForm(form);

    if (success) {
      form.reset();
      if (submitText) submitText.textContent = 'REQUEST CONSULTATION';
      if (submitSpinner) submitSpinner.classList.add('hidden');
      if (submitBtn) submitBtn.disabled = false;
      if (successMsg) successMsg.classList.remove('hidden');

      setTimeout(() => {
        if (successMsg) successMsg.classList.add('hidden');
      }, 5000);
    } else {
      if (submitText) submitText.textContent = 'REQUEST CONSULTATION';
      if (submitSpinner) submitSpinner.classList.add('hidden');
      if (submitBtn) submitBtn.disabled = false;
    }
  };

  form._submitHandler = submitHandler;
  form.addEventListener('submit', submitHandler);

  form.querySelectorAll('input, select, textarea').forEach(field => {
    field.addEventListener('blur', () => {
      if (field.hasAttribute('required') || field.id === 'phone') {
        validateSingleField(field);
      }
    });
  });
}

function getErrorMessage(fieldId) {
  const messages = {
    name: 'Please enter your name.',
    phone: 'Please enter a valid phone number.',
    message: 'Please enter your message.',
  };
  return messages[fieldId] || 'This field is required.';
}

function isValidPhone(phone) {
  return /^[\+]?[\d][\d\s\-\(\)]{6,}$/.test(phone);
}

function showFieldError(field, message) {
  const wrapper = field.closest('div');
  if (!wrapper) return;

  field.classList.add('border-red-500', 'focus:border-red-500', 'focus:ring-red-500');
  field.setAttribute('aria-invalid', 'true');

  let errorEl = wrapper.querySelector('.error-text');
  if (!errorEl) {
    errorEl = document.createElement('p');
    errorEl.className = 'error-text text-xs text-red-600 mt-1';
    wrapper.appendChild(errorEl);
  }
  errorEl.textContent = message;
  errorEl.classList.remove('hidden');
}

function clearFormErrors(form) {
  form.querySelectorAll('.error-text').forEach(el => el.classList.add('hidden'));
  form.querySelectorAll('input, select, textarea').forEach(field => {
    field.classList.remove('border-red-500', 'focus:border-red-500', 'focus:ring-red-500');
    field.removeAttribute('aria-invalid');
  });
}

function validateSingleField(field) {
  const wrapper = field.closest('div');
  if (!wrapper) return;

  const existingError = wrapper.querySelector('.error-text');
  if (existingError) existingError.classList.add('hidden');
  field.classList.remove('border-red-500', 'focus:border-red-500', 'focus:ring-red-500');

  let valid = true;
  let msg = '';

  if (field.hasAttribute('required') && !field.value.trim()) {
    valid = false;
    msg = getErrorMessage(field.id);
  } else if (field.id === 'phone' && field.value && !isValidPhone(field.value)) {
    valid = false;
    msg = 'Please enter a valid phone.';
  }

  if (!valid) {
    showFieldError(field, msg);
  }
}

async function sendForm(form) {
  const formUrl = (typeof CONFIG !== 'undefined' && CONFIG.API_URL)
    ? CONFIG.API_URL
    : '';

  if (!formUrl) {
    console.error('API_URL not configured');
    return false;
  }

  const data = {
    name: form.name.value,
    phone: form.phone.value,
    message: form.message.value
  };

  try {
    const response = await fetch(formUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data)
    });

    return true;
  } catch (error) {
    console.error('Form submission error:', error);
    return false;
  }
}

window.TrustSiteForm = {
  initFormValidation,
  sendForm
};
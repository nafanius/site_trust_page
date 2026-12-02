/**
 * Developer configuration.
 * Do NOT put CMS content here.
 * Content lives in Google Sheets.
 */
const CONFIG = {
  // Replace with your deployed Google Apps Script Web App URL
  // Example: "https://script.google.com/macros/s/XXXXXXXXXXXXXXXX/exec"
  API_URL: "https://script.google.com/macros/s/AKfycbwosK24VE3BMlDgTIoUxeVWv6ZVeotTRHNwVnAqK-8fF4hA-pxMZL95nPyYQ3g518Lg/exec",

  //api for form
  // API_FORM: "https://script.google.com/macros/s/AKfycbzfd1LKEN-JPXoHC3dbWNyqsgWT10NwoQbC9FBU42sq4Zqrq5pn9UL1qCO7c5fPsi4TsQ/exec",

  // Default fallback language if a translation is missing
  FALLBACK_LANGUAGE: "en",

  // Number of news items to show per page (used by news.js)
  NEWS_PER_PAGE: 12,

  // Canonical site URL used for SEO (canonical, og:url, sitemap).
  // GitHub Pages project site: https://<user>.github.io/<repo>/
  DOMAIN_NAME: 'https://nafanius.github.io/site_trust_page',

  // Site name for SEO and page title
  SITE_NAME: 'Trust In Poland Legal'

};

// Freeze to prevent accidental mutation in client code
Object.freeze(CONFIG);

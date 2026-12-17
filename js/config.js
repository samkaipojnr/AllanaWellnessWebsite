/*
 * Allana Wellness: site configuration. The ONE place to connect the enquiry form (see README.md).
 *
 * formEndpoint: the form URL from your form provider, e.g. Formspree "https://formspree.io/f/abcdwxyz".
 *
 * While the endpoint still contains a [placeholder], the form sends NOTHING. It validates,
 * then shows a "not connected yet" message, so no real submission is ever made by accident.
 */
window.AW_CONFIG = {
  formEndpoint: "https://formspree.io/f/[YOUR_FORM_ID]",
  contactEmail: "[Email address]"
};

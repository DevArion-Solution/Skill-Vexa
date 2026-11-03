export function siteContactEmails(config) {
  if (Array.isArray(config.contactEmails)) {
    return config.contactEmails.filter((email) => typeof email === "string" && email.trim());
  }
  return config.email ? [config.email] : [];
}

export function siteContactPhones(config) {
  if (Array.isArray(config.contactPhones)) {
    return config.contactPhones.filter((phone) => typeof phone === "string" && phone.trim());
  }
  return config.phone ? [config.phone] : [];
}

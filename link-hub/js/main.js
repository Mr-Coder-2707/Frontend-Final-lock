// Verified CARBONA destinations. Social accounts have no direct URLs yet;
// the official website lists each as coming soon.
const LINKS = Object.freeze({
  website: "https://www.carbona.me",
  email: "mailto:Carbona.info@gmail.com",
  phone: "tel:+201155328297",
  social: [
    { name: "Facebook", url: "", icon: '<path d="M14 8h3V4h-3a5 5 0 0 0-5 5v3H6v4h3v6h4v-6h3l1-4h-4V9a1 1 0 0 1 1-1Z"/>' },
    { name: "Instagram", url: "", icon: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="18" cy="6" r=".8" fill="currentColor"/>' },
    { name: "LinkedIn", url: "", icon: '<path d="M5 9v10M5 5v.1M10 19v-6a4 4 0 0 1 8 0v6M10 10v9"/>' },
    { name: "X", url: "", icon: '<path d="m5 4 14 16M19 4 5 20"/>' },
    { name: "YouTube", url: "", icon: '<rect x="3" y="5" width="18" height="14" rx="4"/><path d="m10 9 5 3-5 3z" fill="currentColor" stroke="none"/>' },
    { name: "WhatsApp", url: "", icon: '<path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4.2A8 8 0 1 1 20 11.5Z"/><path d="M9 8.5c.5 2 2 3.5 4 4l1-1 2 1c-.2 1.3-1.2 2.2-2.5 2.1A8 8 0 0 1 8.4 9c-.1-1.3.8-2.3 2.1-2.5l1 2-1 1Z"/>' },
    { name: "TikTok", url: "", icon: '<path d="M14 4v10.5a4 4 0 1 1-4-4M14 4c.5 3 2.5 5 5 5"/>' }
  ]
});

for (const anchor of document.querySelectorAll("[data-link]")) {
  const destination = LINKS[anchor.dataset.link];
  if (destination) anchor.href = destination;
}

const socialContainer = document.querySelector("#social-links");
for (const platform of LINKS.social) {
  const card = document.createElement(platform.url ? "a" : "div");
  card.className = `social-card${platform.url ? " is-linked" : " is-coming-soon"}`;
  if (platform.url) {
    card.href = platform.url;
    card.target = "_blank";
    card.rel = "noopener noreferrer";
    card.setAttribute("aria-label", `Visit CARBONA on ${platform.name}`);
  } else {
    card.setAttribute("aria-label", `${platform.name}: official link coming soon`);
  }
  card.innerHTML = `<span class="social-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${platform.icon}</svg></span><span class="social-copy"><strong>${platform.name}</strong><small>${platform.url ? "Visit our official page" : "Link coming soon"}</small></span>`;
  socialContainer.append(card);
}

document.querySelector("#year").textContent = new Date().getFullYear();

export const socialProfiles = [
  { id: "instagram", name: "Instagram", username: "@carbona.info", url: "https://www.instagram.com/carbona.info/", label: { en: "CARBONA on Instagram", ar: "كربونة على إنستغرام" } },
  { id: "facebook", name: "Facebook", username: "@Carbona.eg", url: "https://www.facebook.com/Carbona.eg", label: { en: "CARBONA on Facebook", ar: "كربونة على فيسبوك" } },
  { id: "tiktok", name: "TikTok", username: "@carbona.eg", url: "https://www.tiktok.com/@carbona.eg", label: { en: "CARBONA on TikTok", ar: "كربونة على تيك توك" } },
  { id: "linkedin", name: "LinkedIn", username: "Carbona | كربونة", url: "https://www.linkedin.com/company/carbona-%D9%83%D8%B1%D8%A8%D9%88%D9%86%D8%A9/", label: { en: "CARBONA on LinkedIn", ar: "كربونة على لينكدإن" } },
] as const;

export const organizationSocialUrls = socialProfiles.map(p => p.url);

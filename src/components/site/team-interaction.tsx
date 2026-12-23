"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ChevronDown, Github, Linkedin, X } from "lucide-react";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { profileCopy, profileName, profileSlug, teamProfiles, type TeamProfile } from "@/lib/team-profiles";
import { ProfileBiography } from "./profile-biography";
import { ProfileRoleDetails } from "./profile-role-details";
import styles from "./team-interaction.module.css";

function Avatar({ profile, index, descriptive = false }: { profile: TeamProfile; index: number; descriptive?: boolean }) {
  return (
    <span className={styles.avatar} aria-hidden={descriptive && profile.photo ? undefined : true}>
      {profile.photo ? (
        <Image src={profile.photo.src} alt={descriptive ? profile.photo.alt : ""} fill sizes="(max-width: 600px) 56px, 96px" className={styles.photo} />
      ) : (
        <span className={styles.monogram}><span>{String(index + 1).padStart(2, "0")}</span></span>
      )}
    </span>
  );
}

function ProfileDetails({ profile, index, locale }: { profile: TeamProfile; index: number; locale: SupportedLocale }) {
  const c = profileCopy[locale];
  return (
    <div className={styles.details}>
      {!profile.name && <p className={styles.pending}>{c.placeholder} · {c.pending}</p>}
      {profile.tagline?.[locale] && <p className={styles.pending}>{profile.tagline[locale]}</p>}
      <dl>
        <div><dt>{c.role}</dt><dd>{profile.role?.[locale] ?? c.unavailable}</dd></div>
        <div><dt>{c.specialization}</dt><dd>{profile.specialization?.[locale] ?? c.unavailable}</dd></div>
        <div><dt>{c.biography}</dt><dd>{profile.biography?.[locale]
          ? <ProfileBiography text={profile.biography[locale]} locale={locale} />
          : c.unavailable}</dd></div>
        {profile.skills?.length ? <div><dt>{c.skills}</dt><dd>{profile.skills.join(", ")}</dd></div> : null}
        {profile.brand && <div><dt>{c.brand}</dt><dd>{profile.brand}</dd></div>}
      </dl>
        {profile.roleDetails && <ProfileRoleDetails details={profile.roleDetails} locale={locale} />}
      {(profile.github || profile.linkedin) && <div className={styles.socials}>
        {profile.github && <a href={profile.github}><Github size={16} aria-hidden="true" /> GitHub</a>}
        {profile.linkedin && <a href={profile.linkedin}><Linkedin size={16} aria-hidden="true" /> LinkedIn</a>}
      </div>}
      <a className={styles.fullProfile} href={`/${locale}/team/${encodeURIComponent(profileSlug(profile))}`}>
        {c.viewProfile}
      </a>
      <span className="sr-only">{profileName(profile, index, locale)}</span>
    </div>
  );
}

export function TeamInteraction({ locale }: { locale: SupportedLocale }) {
  const c = profileCopy[locale];
  const [expanded, setExpanded] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [closing, setClosing] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLAnchorElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (selected !== null && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [selected]);

  useEffect(() => {
    if (!expanded) return;
    const outside = (event: PointerEvent) => {
      if (!panel.current?.contains(event.target as Node) && !dialog.current?.open) {
        setExpanded(false);
        setPinned(false);
      }
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [expanded]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function closeProfile() {
    if (closing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      dialog.current?.close();
      return;
    }
    setClosing(true);
    timer.current = setTimeout(() => dialog.current?.close(), 160);
  }

  function onDialogClose() {
    setSelected(null);
    setClosing(false);
    const keepExpanded = pinned || Boolean(document.getElementById("team-avatar-fan")?.matches(":hover"));
    if (!keepExpanded) {
      setExpanded(false);
      panel.current?.querySelector("button")?.focus();
    } else {
      trigger.current?.focus();
    }
  }

  return (
    <>
      <section
        ref={panel}
        className={styles.panel}
        aria-labelledby="profiles-heading"
        data-expanded={expanded}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node) && !pinned && !dialog.current?.open) setExpanded(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !dialog.current?.open) {
            setExpanded(false);
            setPinned(false);
            panel.current?.querySelector("button")?.focus();
          }
        }}
      >
        <p className={styles.eyebrow}>CARBONA</p>
        <h2 id="profiles-heading">{c.heading}</h2>
        <p className={styles.status}>{c.pending}</p>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={expanded}
          aria-controls="team-avatar-fan"
          onClick={() => {
            if (expanded) { setExpanded(false); setPinned(false); }
            else { setExpanded(true); setPinned(true); }
          }}
        >
          <span className={styles.hint}>
            <span className={styles.hoverHint}>{expanded ? c.collapse : c.hint}</span>
            <span className={styles.touchHint}>{expanded ? c.collapse : c.touchHint}</span>
            <ChevronDown size={16} aria-hidden="true" />
          </span>
        </button>
        <div
          id="team-avatar-fan"
          className={styles.fan}
          aria-hidden={!expanded}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse" && window.matchMedia("(min-width: 760px) and (hover: hover)").matches) setExpanded(true);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse" && !pinned && !dialog.current?.open) setExpanded(false);
          }}
        >
          {teamProfiles.map((profile, index) => (
            <a
              key={profile.id}
              className={styles.fanItem}
              style={{
                "--col": index % 7, "--row": Math.floor(index / 7),
                "--mobile-col": index % 4, "--mobile-row": Math.floor(index / 4),
                "--offset": index - 6.5, "--index": index + 1,
                "--fan-x": ((index % 7 + .5) / 7 - .5) * 100,
                "--fan-y": -10 + Math.floor(index / 7) * 116 + [18, 8, 2, 0, 2, 8, 18][index % 7],
                "--rotation": (index % 7 - 3) * 1.2,
                "--mobile-x": ((index % 4 + .5) / 4 - .5) * 100,
                "--mobile-y": -12 + Math.floor(index / 4) * 100,
                "--delay": `${index * 30}ms`,
                "--return-delay": `${(13 - index) * 30}ms`,
              } as CSSProperties}
              href={`/${locale}/team/${encodeURIComponent(profileSlug(profile))}`}
              tabIndex={expanded ? 0 : -1}
              aria-label={profileName(profile, index, locale)}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                if (!expanded) {
                  setExpanded(true);
                  setPinned(true);
                  return;
                }
                trigger.current = event.currentTarget;
                setSelected(index);
              }}
            >
              <Avatar profile={profile} index={index} />
              <span className={styles.fanName}>{profileName(profile, index, locale)}</span>
            </a>
          ))}
        </div>
      </section>
      <section className={styles.roster} aria-labelledby="roster-heading">
        <h2 id="roster-heading">{c.profiles}</h2>
        <div className={styles.rosterGrid}>
          {teamProfiles.map((profile, index) => (
            <article key={profile.id} id={profile.id} className={styles.record}>
              <details>
                <summary>
                  <Avatar profile={profile} index={index} />
                  <span>{profileName(profile, index, locale)}{profile.role?.[locale] && <small className={styles.recordRole}>{profile.role[locale]}</small>}</span>
                </summary>
                <ProfileDetails profile={profile} index={index} locale={locale} />
              </details>
              {profile.name && profile.role?.[locale] && <a className={styles.recordLink} href={`/${locale}/team/${encodeURIComponent(profileSlug(profile))}`}>
                {c.viewProfile} · {profile.name}
              </a>}
            </article>
          ))}
        </div>
      </section>
      <dialog
        ref={dialog}
        className={styles.dialog}
        data-closing={closing}
        aria-labelledby="profile-dialog-title"
        onClose={onDialogClose}
        onCancel={(event) => { event.preventDefault(); closeProfile(); }}
        onClick={(event) => { if (event.target === event.currentTarget) closeProfile(); }}
      >
        {selected !== null && <div className={styles.dialogInner}>
          <button type="button" autoFocus className={styles.close} aria-label={c.close} onClick={closeProfile}><X size={20} /></button>
          <Avatar profile={teamProfiles[selected]} index={selected} descriptive />
          <h2 id="profile-dialog-title">{profileName(teamProfiles[selected], selected, locale)}</h2>
          <ProfileDetails profile={teamProfiles[selected]} index={selected} locale={locale} />
        </div>}
      </dialog>
    </>
  );
}

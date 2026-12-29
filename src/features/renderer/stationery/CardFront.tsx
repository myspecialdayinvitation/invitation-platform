import type { RenderModel } from '@/features/invitations/model';
import { isScriptFamily, resolveFonts, themeStationery } from '@/features/theme/model';
import { Ornament } from '../ornaments';
import { CardAccentLayer, MilestoneBadgeArt } from './birthdayElements';
import { cardText } from './cardText';

/**
 * The card front: a portrait 5x7 stationery card - paper, template frame and
 * ornaments, display typography (the template's font pair), names, headline,
 * date/time and venue. Sizes are in container units, so the same component
 * works as a 90px thumbnail and a 460px card.
 */
export function CardFront({
  model,
  className,
  id,
  as: Tag = 'div',
}: {
  model: RenderModel;
  className?: string;
  id?: string;
  as?: 'div' | 'section';
}) {
  const theme = model.theme;
  const st = themeStationery(theme);
  const t = cardText(model);
  const ornament = theme.options.ornament;
  const frame = theme.options.frame;
  const textAlign = theme.options.textAlign ?? 'center';
  const badge = theme.options.milestoneBadge ?? 'none';
  const accents = theme.options.cardAccents ?? [];
  const fonts = resolveFonts(theme);
  const script = isScriptFamily(theme.advanced_typography?.headingFamily ?? fonts.preset.heading.family);
  const couple = t.names.kind === 'couple';
  const longName = t.names.text.length > (script ? 16 : 22);

  return (
    <Tag
      id={id}
      className={`sc-card${className ? ` ${className}` : ''}`}
      data-shape={st.cardShape}
      data-frame={frame}
      data-ornament={ornament}
      data-align={textAlign}
      data-badge={badge}
      data-script={script ? 'true' : 'false'}
      data-photo={t.photo ? 'true' : 'false'}
      data-couple={couple ? 'true' : 'false'}
      aria-label={`Invitation card: ${t.names.text}${t.date ? `, ${t.date}` : ''}`}
      data-testid="card-front"
    >
      <div className="sc-card__paper" aria-hidden="true" />
      <CardAccentLayer accents={accents} />
      <div className="sc-card__frame" aria-hidden="true" />
      {ornament !== 'none' ? (
        <div className="sc-card__corners" aria-hidden="true">
          <Ornament kind={ornament} variant="corner" className="sc-corner sc-corner--tl" />
          <Ornament kind={ornament} variant="corner" className="sc-corner sc-corner--tr" />
          <Ornament kind={ornament} variant="corner" className="sc-corner sc-corner--bl" />
          <Ornament kind={ornament} variant="corner" className="sc-corner sc-corner--br" />
        </div>
      ) : null}
      <div className="sc-card__body">
        {t.photo ? (
          <div className="sc-card__photo-wrap">
            {badge !== 'none' ? <MilestoneBadgeArt kind={badge} className="sc-milestone--compact" /> : null}
            <div className="sc-card__photo" data-shape={t.photoShape === 'cover' ? 'rectangle' : t.photoShape}>
              <img src={t.photo} alt="" decoding="async" style={t.photoStyle} />
            </div>
          </div>
        ) : badge !== 'none' ? (
          <MilestoneBadgeArt kind={badge} />
        ) : ornament !== 'none' ? (
          <Ornament kind={ornament} variant="crest" className="sc-card__crest" />
        ) : null}
        {t.eyebrow ? <p className="sc-card__eyebrow">{t.eyebrow}</p> : null}
        <h1 className="sc-card__names" data-long={longName ? 'true' : 'false'}>
          {couple ? (
            <>
              <span>{t.names.parts[0]}</span>
              <span className="sc-card__amp" aria-label="and">
                &amp;
              </span>
              <span>{t.names.parts[1]}</span>
            </>
          ) : (
            t.names.text
          )}
        </h1>
        {t.subline ? <p className="sc-card__subline">{t.subline}</p> : null}
        {(t.date || t.venue) && ornament !== 'none' ? (
          <Ornament kind={ornament} variant="divider" className="sc-card__divider" />
        ) : (
          <span className="sc-card__rule" aria-hidden="true" />
        )}
        {t.date && t.showDate ? (
          <p className="sc-card__when">
            <span>{t.date}</span>
            {t.time ? <span>{t.time}</span> : null}
          </p>
        ) : null}
        {t.venue || t.place ? (
          <p className="sc-card__where">
            {t.venue ? <span>{t.venue}</span> : null}
            {t.place ? <span>{t.place}</span> : null}
          </p>
        ) : null}
      </div>
    </Tag>
  );
}

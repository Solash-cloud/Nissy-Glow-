import React, {useEffect, useMemo, useState} from 'react';
import {CalendarDays, Download, Image as ImageIcon, Smartphone, Sparkles} from 'lucide-react';
import type {ResolvedSeason, SeasonalThemeMode} from '../types';
import {MASCOT_NAVIDAD_IMAGE_URL} from '../lib/api';
import {SeasonalHolidayCalendarGrid} from './SeasonalCalendarModal';

type CalendarPillar = 'Lanzamiento' | 'Promoción' | 'Comunidad';

interface CalendarDayItem {
  day: number;
  dateLabel: string;
  pillar: CalendarPillar;
  format: string;
  title: string;
  detail: string;
}

interface CalendarWeekGroup {
  id: string;
  phaseTitle: string;
  dateRange: string;
  subtitle: string;
  days: CalendarDayItem[];
}

const CALENDAR_WEEKS: CalendarWeekGroup[] = [
  {
    id: 'semana-1',
    phaseTitle: 'Semana 1 · Antes y Presentación de la App',
    dateRange: '17 al 23 de noviembre',
    subtitle: 'Expectativa online sin tienda física · Presentación oficial de Nissy Glow',
    days: [
      {
        day: 1,
        dateLabel: 'Mar 17 nov',
        pillar: 'Comunidad',
        format: 'Manos + mesa',
        title: 'Expectativa navideña online',
        detail: 'Solo tus manos ordenando cajitas con luces. Texto: "Preparando algo especial 100% online".',
      },
      {
        day: 2,
        dateLabel: 'Mié 18 nov',
        pillar: 'Comunidad',
        format: 'Historias encuesta',
        title: '¿Qué quieres ver primero?',
        detail: 'Encuesta rápida: Team Maquillaje & Skincare vs. Team Personajes Kawaii.',
      },
      {
        day: 3,
        dateLabel: 'Jue 19 nov',
        pillar: 'Lanzamiento',
        format: 'Imagen Nissy Chibi',
        title: 'Presenta a Nissy navideña',
        detail: 'Muestra a Nissy Chibi: "Ella te ayudará a elegir tus regalos desde tu celular".',
      },
      {
        day: 4,
        dateLabel: 'Vie 20 nov',
        pillar: 'Promoción',
        format: 'Cuenta regresiva',
        title: 'Aviso antes del estreno',
        detail: 'Sticker de cuenta regresiva + adelanto de descuentos al lanzar la app.',
      },
      {
        day: 5,
        dateLabel: 'Sáb 21 nov',
        pillar: 'Lanzamiento',
        format: 'Manos / pantalla',
        title: '¡Estreno de la App Nissy Glow!',
        detail: 'Presentación oficial navegando la app desde el celular (opcional salir 3 seg o solo manos).',
      },
      {
        day: 6,
        dateLabel: 'Dom 22 nov',
        pillar: 'Lanzamiento',
        format: 'Grabación pantalla',
        title: 'Tour rápido por la app',
        detail: 'Muestra Categorías, cómo guardar en Favoritos y agregar al carrito en 15 seg.',
      },
      {
        day: 7,
        dateLabel: 'Lun 23 nov',
        pillar: 'Comunidad',
        format: 'Mini guía visual',
        title: 'Cómo instalar y usar Nissy IA',
        detail: 'Capturas de pantalla enseñando a instalar la app y chatear con Nissy.',
      },
    ],
  },
  {
    id: 'semana-2',
    phaseTitle: 'Semana 2 · Ofertas, Black Friday y Catálogo',
    dateRange: '24 al 30 de noviembre',
    subtitle: 'Impulso de compras anticipadas desde casa · Promociones de fin de mes',
    days: [
      {
        day: 8,
        dateLabel: 'Mar 24 nov',
        pillar: 'Promoción',
        format: 'Carrusel limpio',
        title: 'Estreno de Ofertas Especiales',
        detail: '4 fotos de productos rebajados con enlace directo a la app Nissy Glow.',
      },
      {
        day: 9,
        dateLabel: 'Mié 25 nov',
        pillar: 'Comunidad',
        format: 'Caja de preguntas',
        title: '¿Para quién buscas regalo?',
        detail: 'Responde en historias con capturas de la app recomendando opciones reales.',
      },
      {
        day: 10,
        dateLabel: 'Jue 26 nov',
        pillar: 'Lanzamiento',
        format: 'Reel solo manos',
        title: 'Especial Sanrio, Disney & Anime',
        detail: 'Primer plano en mano de Kuromi, Hello Kitty o Stitch con luces suaves detrás.',
      },
      {
        day: 11,
        dateLabel: 'Vie 27 nov',
        pillar: 'Promoción',
        format: 'Capturas + WA',
        title: 'Black Friday 100% Virtual',
        detail: 'Destaca la pestaña Ofertas: compra en línea sin hacer filas ni salir de casa.',
      },
      {
        day: 12,
        dateLabel: 'Sáb 28 nov',
        pillar: 'Comunidad',
        format: 'ASMR solo manos',
        title: 'Empacando un pedido real',
        detail: 'Sonido de burbuja, listón y tarjetita preparando un paquete sobre la mesa.',
      },
      {
        day: 13,
        dateLabel: 'Dom 29 nov',
        pillar: 'Promoción',
        format: 'Collage / Estado WA',
        title: 'Cierre ofertas de noviembre',
        detail: 'Top 3 favoritos más pedidos con descuento antes de cambiar de mes.',
      },
      {
        day: 14,
        dateLabel: 'Lun 30 nov',
        pillar: 'Lanzamiento',
        format: 'Carrusel aesthetic',
        title: 'Skincare y Belleza en casa',
        detail: 'Fotos claras sobre tela blanca/navideña mostrando productos de cuidado facial.',
      },
    ],
  },
  {
    id: 'semana-3',
    phaseTitle: 'Semana 3 · Diciembre, Intercambios y Rutinas',
    dateRange: '1 al 9 de diciembre',
    subtitle: 'Aguinaldos, amigo secreto, combos por cantidad y prueba social',
    days: [
      {
        day: 15,
        dateLabel: 'Mar 1 dic',
        pillar: 'Comunidad',
        format: 'Imagen + texto',
        title: '¡Bienvenido diciembre!',
        detail: 'Mensaje navideño cercano agradeciendo la confianza en tu tienda online.',
      },
      {
        day: 16,
        dateLabel: 'Mié 2 dic',
        pillar: 'Lanzamiento',
        format: 'Toma cenital mesa',
        title: 'Sets para Amigo Secreto',
        detail: '3 combos armados sobre la mesa (económico, kawaii y beauty) listos para regalar.',
      },
      {
        day: 17,
        dateLabel: 'Jue 3 dic',
        pillar: 'Promoción',
        format: 'Gráfico / Post',
        title: 'Descuentos por cantidad',
        detail: 'Explica cómo ahorran al llevar varios regalos juntos para familia o amigas.',
      },
      {
        day: 18,
        dateLabel: 'Vie 4 dic',
        pillar: 'Comunidad',
        format: 'Swatches en mano',
        title: 'Textura real sin filtros',
        detail: 'Aplica gloss, sérum o crema en el dorso de tu mano con luz natural de ventana.',
      },
      {
        day: 19,
        dateLabel: 'Sáb 5 dic',
        pillar: 'Lanzamiento',
        format: 'Carrusel catálogo',
        title: 'Recién llegados de diciembre',
        detail: 'Muestra las novedades marcadas como Nuevos con su código y stock limitado.',
      },
      {
        day: 20,
        dateLabel: 'Dom 6 dic',
        pillar: 'Promoción',
        format: 'Historias + enlace',
        title: 'Favoritos en descuento',
        detail: 'Capturas de productos populares que están rebajados hoy en la tienda.',
      },
      {
        day: 21,
        dateLabel: 'Lun 7 dic',
        pillar: 'Comunidad',
        format: 'Encuesta Esto/Aquello',
        title: 'Votación rápida navideña',
        detail: 'Pares de fotos (ej. bolso pastel vs. negro, gloss vs. tinta) para que elijan.',
      },
      {
        day: 22,
        dateLabel: 'Mar 8 dic',
        pillar: 'Lanzamiento',
        format: 'Transición manos',
        title: 'Top 5 más pedidos',
        detail: 'Video corto cambiando productos con la mano al ritmo de música navideña.',
      },
      {
        day: 23,
        dateLabel: 'Mié 9 dic',
        pillar: 'Promoción',
        format: 'Infografía limpia',
        title: 'Envíos a todo Honduras',
        detail: 'Explica en 3 pasos cómo pedir online, confirmar pago y rastrear en Mi Cuenta.',
      },
    ],
  },
  {
    id: 'semana-4',
    phaseTitle: 'Semana 4 · Recta Final de Regalos y Cierre',
    dateRange: '10 al 16 de diciembre',
    subtitle: 'Seguridad para comprar online, envíos a tiempo y agradecimiento final',
    days: [
      {
        day: 24,
        dateLabel: 'Jue 10 dic',
        pillar: 'Comunidad',
        format: 'Carrusel reseñas',
        title: 'Opiniones de Comunidad',
        detail: 'Capturas reales de reseñas y unboxings subidos dentro de la app Nissy Glow.',
      },
      {
        day: 25,
        dateLabel: 'Vie 11 dic',
        pillar: 'Promoción',
        format: 'Carrusel por persona',
        title: 'Guía: Mamá, Hermana, Amiga',
        detail: 'Propuestas listas según cada estilo para comprar en minutos sin salir de casa.',
      },
      {
        day: 26,
        dateLabel: 'Sáb 12 dic',
        pillar: 'Lanzamiento',
        format: 'Reel mesa + texto',
        title: 'Última reposición de stock',
        detail: 'Muestra los artículos favoritos que volvieron a estar disponibles antes de quincena.',
      },
      {
        day: 27,
        dateLabel: 'Dom 13 dic',
        pillar: 'Comunidad',
        format: 'Foto celular + taza',
        title: 'Emprendiendo 100% online',
        detail: 'App abierta junto a una cajita de envío agradeciendo el apoyo en Honduras.',
      },
      {
        day: 28,
        dateLabel: 'Lun 14 dic',
        pillar: 'Promoción',
        format: 'Historia + Estado WA',
        title: 'Últimos días envío navideño',
        detail: 'Avisa fecha límite recomendada para asegurar entregas antes del 24 de dic.',
      },
      {
        day: 29,
        dateLabel: 'Mar 15 dic',
        pillar: 'Lanzamiento',
        format: 'Grabación pantalla',
        title: 'Regalos de último momento',
        detail: '4 opciones de entrega inmediata que gustan a cualquiera y salen rápido.',
      },
      {
        day: 30,
        dateLabel: 'Mié 16 dic',
        pillar: 'Comunidad',
        format: 'Cierre + sorpresa',
        title: 'Cierre de los 30 días',
        detail: 'Mensaje navideño de la app, gracias totales y cupón especial por comentar.',
      },
    ],
  },
];

const PILLAR_COLORS: Record<CalendarPillar, {bg: string; border: string; text: string}> = {
  Lanzamiento: {bg: '#FBF0F2', border: '#E4B8C1', text: '#9E2A3B'},
  Promoción: {bg: '#EEF7F2', border: '#B9DEC9', text: '#1E4D3B'},
  Comunidad: {bg: '#FDF7EB', border: '#E5CFA2', text: '#8C6320'},
};

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawSnowflakeAccent(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  alpha = 0.28
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-radius, 0);
    ctx.lineTo(radius, 0);
    ctx.stroke();
    ctx.rotate(Math.PI / 3);
  }
  ctx.restore();
}

function drawMascotBadge(
  ctx: CanvasRenderingContext2D,
  mascotImg: HTMLImageElement | null,
  cx: number,
  cy: number,
  radius: number
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 3, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#C99D52';
  ctx.stroke();

  if (mascotImg && mascotImg.complete && mascotImg.naturalWidth > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(mascotImg, cx - radius, cy - radius, radius * 2, radius * 2);
  } else {
    ctx.fillStyle = '#9E2A3B';
    ctx.font = 'bold 28px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NG', cx, cy);
  }
  ctx.restore();
}

function renderFull30DayPoster(mascotImg: HTMLImageElement | null): string {
  const width = 1800;
  const sidePad = 56;
  const cols = 3;
  const gapX = 20;
  const gapY = 16;
  const cardW = (width - sidePad * 2 - gapX * (cols - 1)) / cols;
  const cardH = 156;
  const startY = 290;
  const totalRows = CALENDAR_WEEKS.reduce((sum, w) => sum + Math.ceil(w.days.length / cols), 0);
  const height = startY + CALENDAR_WEEKS.length * (66 + 18) + totalRows * (cardH + gapY) + 88;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Soft ivory background
  ctx.fillStyle = '#FFFEFC';
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative border
  drawRoundRect(ctx, 26, 26, width - 52, height - 52, 28);
  ctx.strokeStyle = '#DEC291';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Header panel
  drawRoundRect(ctx, 54, 52, width - 108, 210, 24);
  ctx.fillStyle = '#FCF7F2';
  ctx.fill();
  ctx.strokeStyle = '#EBD9CA';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawSnowflakeAccent(ctx, 130, 108, 24, '#C99D52', 0.28);
  drawSnowflakeAccent(ctx, width - 250, 96, 18, '#1E4D3B', 0.22);
  drawSnowflakeAccent(ctx, width - 190, 210, 20, '#9E2A3B', 0.2);

  drawMascotBadge(ctx, mascotImg, 165, 157, 74);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#9E2A3B';
  ctx.font = 'bold 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('NISSY GLOW · EDICIÓN NAVIDAD · 100% TIENDA ONLINE', 274, 104);

  ctx.fillStyle = '#261C1E';
  ctx.font = 'bold 48px Georgia, serif';
  ctx.fillText('Calendario Navideño de 30 Días para Redes', 274, 158);

  ctx.fillStyle = '#5E4E50';
  ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    'Del 17 de noviembre al 16 de diciembre · Contenido sin salir en cámara (manos, productos y pantalla de la app)',
    274,
    200
  );

  // Legend row
  const legendItems: {label: CalendarPillar; x: number}[] = [
    {label: 'Lanzamiento', x: 274},
    {label: 'Promoción', x: 484},
    {label: 'Comunidad', x: 684},
  ];
  for (const item of legendItems) {
    const col = PILLAR_COLORS[item.label];
    drawRoundRect(ctx, item.x, 218, 188, 32, 10);
    ctx.fillStyle = col.bg;
    ctx.fill();
    ctx.strokeStyle = col.border;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = col.text;
    ctx.font = 'bold 17px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`● ${item.label}`, item.x + 16, 240);
  }

  // Render 4 weeks cleanly in 3-column card rows
  let cursorY = startY;

  for (const week of CALENDAR_WEEKS) {
    // Week banner
    drawRoundRect(ctx, sidePad, cursorY, width - sidePad * 2, 52, 12);
    ctx.fillStyle = '#1E4D3B';
    ctx.fill();

    ctx.fillStyle = '#FFFDFB';
    ctx.font = 'bold 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(week.phaseTitle, sidePad + 22, cursorY + 33);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#F5DFB6';
    ctx.font = '600 19px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(week.dateRange, width - sidePad - 22, cursorY + 33);
    ctx.textAlign = 'left';

    cursorY += 66;

    const rowsCount = Math.ceil(week.days.length / cols);
    week.days.forEach((dayItem, idx) => {
      const colIdx = idx % cols;
      const rowIdx = Math.floor(idx / cols);
      const x = sidePad + colIdx * (cardW + gapX);
      const y = cursorY + rowIdx * (cardH + gapY);

      drawRoundRect(ctx, x, y, cardW, cardH, 14);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#E8D9CE';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      const pCol = PILLAR_COLORS[dayItem.pillar];
      // Top header row inside card
      ctx.fillStyle = '#261C1E';
      ctx.font = 'bold 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`Día ${dayItem.day} · ${dayItem.dateLabel}`, x + 16, y + 30);

      // Pillar tag
      ctx.font = 'bold 14px "Plus Jakarta Sans", system-ui, sans-serif';
      const pillW = ctx.measureText(dayItem.pillar).width + 20;
      drawRoundRect(ctx, x + cardW - pillW - 14, y + 12, pillW, 25, 8);
      ctx.fillStyle = pCol.bg;
      ctx.fill();
      ctx.strokeStyle = pCol.border;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = pCol.text;
      ctx.fillText(dayItem.pillar, x + cardW - pillW - 4, y + 29);

      // Format subtitle
      ctx.fillStyle = '#9E2A3B';
      ctx.font = '600 14px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`Formato: ${dayItem.format}`, x + 16, y + 54);

      // Title
      ctx.fillStyle = '#261C1E';
      ctx.font = 'bold 17px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(dayItem.title, x + 16, y + 80);

      // Wrapped detail text
      ctx.fillStyle = '#5E4E50';
      ctx.font = '400 15px "Plus Jakarta Sans", system-ui, sans-serif';
      const lines = wrapCanvasText(ctx, dayItem.detail, cardW - 32).slice(0, 3);
      lines.forEach((line, lIdx) => {
        ctx.fillText(line, x + 16, y + 104 + lIdx * 19);
      });
    });

    cursorY += rowsCount * (cardH + gapY) + 18;
  }

  // Footer tip
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7A202E';
  ctx.font = '600 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    'Tip Nissy Glow: Graba 4–5 clips cortos de tus manos y productos en 30 min con luz de ventana · Repite cada idea en Estados de WhatsApp',
    width / 2,
    height - 54
  );

  let dataUrl = '';
  try {
    dataUrl = canvas.toDataURL('image/png');
  } catch {
    dataUrl = '';
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
  return dataUrl;
}

function renderWeekMobilePoster(
  week: CalendarWeekGroup,
  mascotImg: HTMLImageElement | null
): string {
  const width = 1080;
  const cardH = 128;
  const gapY = 14;
  const headerH = 210;
  const footerH = 74;
  const height = headerH + week.days.length * (cardH + gapY) + footerH + 36;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFEFC';
  ctx.fillRect(0, 0, width, height);

  drawRoundRect(ctx, 20, 20, width - 40, height - 40, 24);
  ctx.strokeStyle = '#DEC291';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Header
  drawRoundRect(ctx, 42, 42, width - 84, 150, 20);
  ctx.fillStyle = '#FCF7F2';
  ctx.fill();
  ctx.strokeStyle = '#EBD9CA';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawMascotBadge(ctx, mascotImg, 122, 117, 52);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#9E2A3B';
  ctx.font = 'bold 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`NISSY GLOW · ${week.dateRange.toUpperCase()}`, 198, 86);

  ctx.fillStyle = '#261C1E';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText(week.phaseTitle, 198, 126);

  ctx.fillStyle = '#5E4E50';
  ctx.font = '500 17px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(week.subtitle, 198, 158);

  let y = headerH + 8;
  const cardW = width - 84;
  const x = 42;

  for (const dayItem of week.days) {
    drawRoundRect(ctx, x, y, cardW, cardH, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#E8D9CE';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    const pCol = PILLAR_COLORS[dayItem.pillar];
    ctx.fillStyle = '#261C1E';
    ctx.font = 'bold 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`Día ${dayItem.day} · ${dayItem.dateLabel}`, x + 22, y + 34);

    ctx.font = 'bold 16px "Plus Jakarta Sans", system-ui, sans-serif';
    const pillText = `${dayItem.pillar} · ${dayItem.format}`;
    const pillW = ctx.measureText(pillText).width + 24;
    drawRoundRect(ctx, x + cardW - pillW - 18, y + 14, pillW, 30, 9);
    ctx.fillStyle = pCol.bg;
    ctx.fill();
    ctx.strokeStyle = pCol.border;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = pCol.text;
    ctx.fillText(pillText, x + cardW - pillW - 6, y + 34);

    ctx.fillStyle = '#9E2A3B';
    ctx.font = 'bold 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(dayItem.title, x + 22, y + 66);

    ctx.fillStyle = '#5E4E50';
    ctx.font = '400 18px "Plus Jakarta Sans", system-ui, sans-serif';
    const lines = wrapCanvasText(ctx, dayItem.detail, cardW - 44).slice(0, 2);
    lines.forEach((line, idx) => {
      ctx.fillText(line, x + 22, y + 95 + idx * 22);
    });

    y += cardH + gapY;
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#1E4D3B';
  ctx.font = '600 17px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('100% Tienda Online · Sin salir en cámara · Nissy Glow Honduras', width / 2, height - 44);

  let dataUrl = '';
  try {
    dataUrl = canvas.toDataURL('image/png');
  } catch {
    dataUrl = '';
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
  return dataUrl;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = /data:([^;]+);/.exec(header || '');
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64 || '');
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], {type: mime});
}

interface AdminSocialCalendarSectionProps {
  activeSeason: ResolvedSeason;
  configuredMode: SeasonalThemeMode;
  isAdmin?: boolean;
  onPreviewSeason: (season: ResolvedSeason) => void;
  onActivateSeason?: (mode: SeasonalThemeMode) => Promise<void>;
}

export const AdminSocialCalendarSection: React.FC<AdminSocialCalendarSectionProps> = ({
  activeSeason,
  configuredMode,
  isAdmin = true,
  onPreviewSeason,
  onActivateSeason,
}) => {
  const [sectionTab, setSectionTab] = useState<'festividades' | 'navidad_30d'>('festividades');
  const [viewMode, setViewMode] = useState<'full' | 'weekly'>('weekly');
  const [mascotLoadedTick, setMascotLoadedTick] = useState(0);
  const [mascotImg, setMascotImg] = useState<HTMLImageElement | null>(null);
  const [downloadStatus, setDownloadStatus] = useState<string>('');
  const [savingMode, setSavingMode] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl = '';

    const loadMascotSafely = async () => {
      try {
        const res = await fetch(MASCOT_NAVIDAD_IMAGE_URL, {credentials: 'include'});
        if (!res.ok) return;
        const blob = await res.blob();
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          if (!active) return;
          setMascotImg(img);
          setMascotLoadedTick((t) => t + 1);
        };
        img.src = objectUrl;
      } catch {
        // Fallback renders clean NG monogram badge so calendar never breaks
      }
    };

    void loadMascotSafely();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, []);

  const fullPosterUrl = useMemo(() => {
    void mascotLoadedTick;
    if (viewMode !== 'full') return '';
    return renderFull30DayPoster(mascotImg);
  }, [viewMode, mascotImg, mascotLoadedTick]);

  const weeklyPosterUrls = useMemo(() => {
    void mascotLoadedTick;
    if (viewMode !== 'weekly') return [];
    return CALENDAR_WEEKS.map((week) => ({
      week,
      url: renderWeekMobilePoster(week, mascotImg),
    }));
  }, [viewMode, mascotImg, mascotLoadedTick]);

  const showTempStatus = (msg: string) => {
    setDownloadStatus(msg);
    window.setTimeout(() => setDownloadStatus(''), 4000);
  };

  const handleDownloadPng = (dataUrl: string, filename: string) => {
    if (!dataUrl) {
      showTempStatus('No se pudo preparar la imagen. Intenta recargar la pestaña.');
      return;
    }
    try {
      const blob = dataUrlToBlob(dataUrl);
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      link.rel = 'noopener';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
      showTempStatus(`Listo: descargando "${filename}". Si no inicia en vista previa, abre la app directo en Chrome/Safari o mantén presionada la imagen.`);
    } catch {
      showTempStatus('Tu navegador bloqueó la descarga automática. Mantén presionada la imagen para guardarla.');
    }
  };

  const handleShareOrSaveMobile = async (dataUrl: string, filename: string, title: string) => {
    if (!dataUrl) return;
    try {
      const blob = dataUrlToBlob(dataUrl);
      const file = new File([blob], filename, {type: 'image/png'});
      if (typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && navigator.canShare({files: [file]})) {
        await navigator.share({files: [file], title});
        showTempStatus('Imagen lista para guardar o compartir.');
        return;
      }
      handleDownloadPng(dataUrl, filename);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      handleDownloadPng(dataUrl, filename);
    }
  };

  const handleActivate = async (mode: SeasonalThemeMode) => {
    if (!onActivateSeason) return;
    setSavingMode(true);
    try {
      await onActivateSeason(mode);
    } finally {
      setSavingMode(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top switcher between Annual Holidays Calendar and 30-day Christmas PNG calendar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--ng-border)] pb-3">
        <button
          type="button"
          onClick={() => setSectionTab('festividades')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            sectionTab === 'festividades'
              ? 'bg-[var(--ng-accent)] text-white'
              : 'border border-[var(--ng-border-strong)] bg-white text-[var(--ng-ink)] hover:border-[var(--ng-accent)]'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Calendario de Festividades del Año</span>
        </button>
        <button
          type="button"
          onClick={() => setSectionTab('navidad_30d')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            sectionTab === 'navidad_30d'
              ? 'bg-[var(--ng-accent)] text-white'
              : 'border border-[var(--ng-border-strong)] bg-white text-[var(--ng-ink)] hover:border-[var(--ng-accent)]'
          }`}
        >
          <CalendarDays className="w-4 h-4" />
          <span>Plan Navideño 30 Días (PNG)</span>
        </button>
      </div>

      {sectionTab === 'festividades' ? (
        <div className="rounded-2xl border border-[var(--ng-border)] bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[var(--ng-ink)]">
                Calendario Anual de Festividades e Íconos
              </h2>
              <p className="text-xs sm:text-sm text-[var(--ng-muted)] mt-1">
                Cada fecha cambia automáticamente el fondo, los adornos (luces, persianitas, confeti o guirnaldas) y el ícono de Nissy Glow. Toca <strong>Vista previa</strong> para ver cualquiera ahora mismo.
              </p>
            </div>
            {onActivateSeason && configuredMode !== 'auto' && (
              <button
                type="button"
                disabled={savingMode}
                onClick={() => handleActivate('auto')}
                className="rounded-xl border border-[var(--ng-gold-border)] bg-[var(--ng-tint)] px-3.5 py-2 text-xs font-semibold text-[var(--ng-accent-ink)] hover:bg-[var(--ng-tint-soft)] cursor-pointer shrink-0"
              >
                Volver a modo Automático
              </button>
            )}
          </div>

          <SeasonalHolidayCalendarGrid
            activeSeason={activeSeason}
            configuredMode={configuredMode}
            isAdmin={isAdmin}
            savingMode={savingMode}
            onPreviewSeason={onPreviewSeason}
            onActivateSeason={onActivateSeason ? handleActivate : undefined}
          />
        </div>
      ) : (
        <>
      <div className="rounded-2xl border border-[#DEC291] bg-[#FCF9F6] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#9E2A3B]">
            <CalendarDays className="w-4 h-4" />
            <span>Calendario en Imagen · 17 nov al 16 dic</span>
          </div>
          <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#261C1E]">
            Calendario Navideño de 30 Días (100% Online)
          </h2>
          <p className="text-xs sm:text-sm text-[#5E4E50] max-w-2xl">
            Listo para guardar en tu celular o computadora. Incluye la etapa previa antes de presentar la app, el estreno de Nissy Glow y contenido sin salir en cámara.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('weekly')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'weekly'
                ? 'bg-[#9E2A3B] text-white'
                : 'border border-[#E4D4C9] bg-white text-[#5E4E50] hover:border-[#9E2A3B]'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            <span>4 imágenes por semana (celular)</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('full')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'full'
                ? 'bg-[#9E2A3B] text-white'
                : 'border border-[#E4D4C9] bg-white text-[#5E4E50] hover:border-[#9E2A3B]'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span>Póster completo (30 días)</span>
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-[#EDE2DA] bg-white px-4 py-3 text-xs text-[#5E4E50] space-y-1">
        <div>
          <strong>Cómo guardarlo en tu teléfono:</strong> Toca <strong>Descargar PNG</strong> (o <strong>Guardar en celular</strong>), o mantén presionada la imagen con tu dedo y elige <strong>Guardar imagen</strong>.
        </div>
        {downloadStatus && (
          <div className="text-[#1E4D3B] font-semibold pt-1">{downloadStatus}</div>
        )}
      </div>

      {viewMode === 'full' ? (
        <div className="rounded-2xl border border-[#EDE2DA] bg-white p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-sm text-[#261C1E]">
                Póster completo del mes (17 noviembre – 16 diciembre)
              </h3>
              <p className="text-xs text-[#5E4E50]">Alta resolución lista para imprimir o guardar.</p>
            </div>
            {fullPosterUrl && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadPng(fullPosterUrl, 'calendario-navidad-30-dias-nissy-glow.png')
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-[#1E4D3B] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Descargar póster PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleShareOrSaveMobile(
                      fullPosterUrl,
                      'calendario-navidad-30-dias-nissy-glow.png',
                      'Calendario Navideño Nissy Glow (30 días)'
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E4D4C9] bg-[#FCF9F6] px-3.5 py-2.5 text-xs font-semibold text-[#261C1E] hover:border-[#9E2A3B] whitespace-nowrap cursor-pointer"
                >
                  <Smartphone className="w-4 h-4 text-[#9E2A3B]" />
                  <span>Guardar en celular</span>
                </button>
              </div>
            )}
          </div>
          {fullPosterUrl && (
            <div className="overflow-hidden rounded-xl border border-[#EDE2DA] bg-[#FCF9F6]">
              <img
                src={fullPosterUrl}
                alt="Calendario Navideño de 30 días Nissy Glow"
                className="w-full h-auto block"
              />
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {weeklyPosterUrls.map(({week, url}) => (
            <div
              key={week.id}
              className="rounded-2xl border border-[#EDE2DA] bg-white p-4 space-y-3 flex flex-col justify-between"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-semibold text-sm text-[#261C1E] truncate">
                    {week.phaseTitle}
                  </h3>
                  <p className="text-xs text-[#5E4E50]">{week.dateRange}</p>
                </div>
                {url && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadPng(url, `calendario-nissy-glow-${week.id}.png`)
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#9E2A3B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#7E1F2D] whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Descargar PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleShareOrSaveMobile(
                          url,
                          `calendario-nissy-glow-${week.id}.png`,
                          `${week.phaseTitle} — Nissy Glow`
                        )
                      }
                      title="Guardar o compartir en celular"
                      aria-label={`Guardar ${week.phaseTitle} en celular`}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E4D4C9] bg-[#FCF9F6] px-2.5 py-2 text-xs font-semibold text-[#261C1E] hover:border-[#9E2A3B] whitespace-nowrap cursor-pointer"
                    >
                      <Smartphone className="w-3.5 h-3.5 text-[#9E2A3B]" />
                    </button>
                  </div>
                )}
              </div>

              {url && (
                <div className="overflow-hidden rounded-xl border border-[#EDE2DA] bg-[#FCF9F6]">
                  <img
                    src={url}
                    alt={`${week.phaseTitle} (${week.dateRange})`}
                    className="w-full h-auto block"
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
        </>
      )}
    </div>
  );
};

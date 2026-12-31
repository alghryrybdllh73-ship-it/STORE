require('dotenv').config();
const fs = require('fs');
const path = require('path');
const {
  Client,
  GatewayIntentBits,
  Partials,
  REST,
  Routes,
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ContainerBuilder,
  SectionBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  ThumbnailBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  EmbedBuilder,
  MessageFlags,
  ChannelType,
  PermissionFlagsBits,
  Events
} = require('discord.js');

const TOKEN = process.env.DISCORD_TOKEN || process.env.TOKEN || '';
const CLIENT_ID = process.env.CLIENT_ID || process.env.APPLICATION_ID || '1588247255209742399';
const GUILD_ID = process.env.GUILD_ID || '';

const DATA_DIR = path.join(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
const RR_FILE = path.join(DATA_DIR, 'reaction_roles.json');
const MOD_FILE = path.join(DATA_DIR, 'mod_logs.json');
const PRODUCTS_FILE = path.join(DATA_DIR, 'products.json');

const DEFAULT_TICKET_DB = {
  tickets: {
    title: 'نظام التذاكر',
    description: 'اختر القسم المناسب من القائمة بالأسفل لفتح تذكرة.',
    color: 0x2b2d31,
    banner: '',
    logChannelId: '',
    defaultCategoryId: '',
    placeholder: 'دعم • WZ',
    buttons: [],
    hiddenOptions: [],
    controlButtons: {},
    active: {},
    totalOpened: 0
  }
};

function loadJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, JSON.stringify(fallback, null, 2), 'utf8');
      return JSON.parse(JSON.stringify(fallback));
    }
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return JSON.parse(JSON.stringify(fallback));
  }
}

function saveJson(file, data) {
  try {
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
  } catch (e) {
    console.error('[Save Error]', e.message);
  }
}

function loadData(name, fallback) {
  return loadJson(path.join(DATA_DIR, `${name}.json`), fallback);
}

function saveData(name, data) {
  saveJson(path.join(DATA_DIR, `${name}.json`), data);
}

function loadRR() {
  return loadJson(RR_FILE, {});
}

function saveRR(data) {
  saveJson(RR_FILE, data);
}

function getGuildDb(guildId, fallbackDb = DEFAULT_TICKET_DB) {
  const root = loadData('wz_db', {});
  if (!guildId) return { root, db: loadData('wz_db', fallbackDb) };
  root.guilds = root.guilds && typeof root.guilds === 'object' ? root.guilds : {};
  if (!root.guilds[guildId]) {
    root.guilds[guildId] = JSON.parse(JSON.stringify(fallbackDb));
    saveData('wz_db', root);
  }
  return { root, db: root.guilds[guildId] };
}

function saveGuildDb(guildId, root, db) {
  if (!guildId) {
    saveData('wz_db', root || db || {});
    return;
  }
  root.guilds = root.guilds && typeof root.guilds === 'object' ? root.guilds : {};
  root.guilds[guildId] = db;
  saveData('wz_db', root);
}

function normalizeNewlines(str = '') {
  return String(str || '').replace(/\\n/g, '\n');
}

function mapButtonStyle(color, fallback = ButtonStyle.Primary) {
  if (!color) return fallback;
  switch (String(color).toLowerCase()) {
    case 'primary':
    case 'blue':
    case 'ازرق':
    case 'أزرق':
      return ButtonStyle.Primary;
    case 'success':
    case 'green':
    case 'اخضر':
    case 'أخضر':
      return ButtonStyle.Success;
    case 'danger':
    case 'red':
    case 'احمر':
    case 'أحمر':
      return ButtonStyle.Danger;
    case 'secondary':
    case 'gray':
    case 'grey':
    case 'رصاصي':
    case 'رمادي':
      return ButtonStyle.Secondary;
    default:
      return fallback;
  }
}

function parseHexColor(input, fallback) {
  if (!input || String(input).toLowerCase() === 'auto') return fallback;
  const named = {
    red: 0xed4245,
    احمر: 0xed4245,
    أحمر: 0xed4245,
    green: 0x57f287,
    اخضر: 0x57f287,
    أخضر: 0x57f287,
    blue: 0x5865f2,
    ازرق: 0x5865f2,
    أزرق: 0x5865f2,
    gold: 0xfee75c,
    yellow: 0xfee75c,
    اصفر: 0xfee75c,
    أصفر: 0xfee75c,
    purple: 0x9b59b6,
    بنفسجي: 0x9b59b6,
    gray: 0x4b5563,
    grey: 0x4b5563,
    رصاصي: 0x4b5563,
    رمادي: 0x4b5563,
    black: 0x111214,
    اسود: 0x111214,
    أسود: 0x111214,
    white: 0xffffff,
    ابيض: 0xffffff,
    أبيض: 0xffffff
  };
  const key = String(input).trim().toLowerCase();
  if (named[key] !== undefined) return named[key];
  const cleaned = key.replace(/^#/, '').replace(/^0x/, '');
  if (/^[0-9a-f]{6}$/i.test(cleaned)) {
    return parseInt(cleaned, 16);
  }
  return fallback;
}

function parseDurationToMs(input) {
  if (!input) return null;
  const s = String(input).trim().toLowerCase();
  const match = s.match(/^(\d+)\s*(s|sec|ث|ثانية|ثواني|m|min|د|دقيقة|دقائق|h|hr|س|ساعة|ساعات|d|day|ي|يوم|أيام)?$/);
  if (!match) return null;
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num <= 0) return null;
  const unit = match[2] || 'm';
  let mult = 60 * 1000;
  if (['s', 'sec', 'ث', 'ثانية', 'ثواني'].includes(unit)) mult = 1000;
  else if (['m', 'min', 'د', 'دقيقة', 'دقائق'].includes(unit)) mult = 60 * 1000;
  else if (['h', 'hr', 'س', 'ساعة', 'ساعات'].includes(unit)) mult = 60 * 60 * 1000;
  else if (['d', 'day', 'ي', 'يوم', 'أيام'].includes(unit)) mult = 24 * 60 * 60 * 1000;
  const ms = num * mult;
  const maxMs = 28 * 24 * 60 * 60 * 1000;
  return Math.min(ms, maxMs);
}

function normalizeEmojiKey(reaction) {
  return reaction.emoji.id ? reaction.emoji.id : reaction.emoji.name;
}

function buildContainerMessage({
  title,
  description,
  accentColor = 0x2b2d31,
  imageUrl = '',
  rows = [],
  sections = [],
  separateSections = false,
  ephemeral = false
}) {
  const container = new ContainerBuilder().setAccentColor(accentColor);
  if (title) {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${normalizeNewlines(title)}`));
  }
  if (description && String(description).trim() !== '') {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(normalizeNewlines(description)));
  }
  if (Array.isArray(sections) && sections.length > 0) {
    const validSecs = sections.filter(s => s && s.text);
    validSecs.forEach((sec, idx) => {
      if (sec.thumbnail) {
        container.addSectionComponents(
          new SectionBuilder()
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(normalizeNewlines(sec.text)))
            .setThumbnailAccessory(new ThumbnailBuilder().setURL(String(sec.thumbnail)))
        );
      } else if (sec.button) {
        container.addSectionComponents(
          new SectionBuilder()
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(normalizeNewlines(sec.text)))
            .setButtonAccessory(sec.button)
        );
      } else {
        container.addTextDisplayComponents(new TextDisplayBuilder().setContent(normalizeNewlines(sec.text)));
      }
      if (separateSections && idx < validSecs.length - 1) {
        container.addSeparatorComponents(
          new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true)
        );
      }
    });
  }
  if (imageUrl) {
    container.addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(imageUrl))
    );
  }
  if (rows.length > 0) {
    container.addSeparatorComponents(
      new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true)
    );
    let actionRowCount = 0;
    for (const item of rows) {
      if (item && typeof item.addComponents === 'function') {
        if (actionRowCount >= 5) break;
        container.addActionRowComponents(item);
        actionRowCount++;
      } else if (item && typeof item.setDivider === 'function') {
        container.addSeparatorComponents(item);
      }
    }
  }
  return {
    components: [container],
    flags: ephemeral ? [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral] : MessageFlags.IsComponentsV2
  };
}

function resolveCategoryId(guild, rawVal) {
  if (!rawVal) return '';
  const cleaned = String(rawVal).trim();
  if (!cleaned || cleaned.toLowerCase() === 'none') return '';
  const match = cleaned.match(/(\d{15,21})/);
  if (!match) return '';
  const id = match[1];
  if (guild) {
    const ch = guild.channels.cache.get(id);
    if (ch && ch.type !== ChannelType.GuildCategory) return '';
  }
  return id;
}

function parseTicketMetaFromTopic(topic = '') {
  const ownerMatch = String(topic || '').match(/owner:(\d{15,21})/);
  const roleMatch = String(topic || '').match(/supportRole:(\d{15,21})/);
  return {
    ownerId: ownerMatch ? ownerMatch[1] : '',
    supportRoleId: roleMatch ? roleMatch[1] : ''
  };
}

function getOrInitTicketMeta(db, ch) {
  if (!db.tickets.active || typeof db.tickets.active !== 'object') db.tickets.active = {};
  const current = db.tickets.active[ch.id] || {};
  const topicParsed = parseTicketMetaFromTopic(ch.topic);
  const meta = {
    ownerId: current.ownerId || topicParsed.ownerId || '',
    supportRoleId: current.supportRoleId || topicParsed.supportRoleId || '',
    claimedBy: current.claimedBy || '',
    lastSummonAt: Number(current.lastSummonAt) || 0,
    lastSupportAt: Number(current.lastSupportAt) || 0
  };
  db.tickets.active[ch.id] = meta;
  return meta;
}

async function exportTicketTranscript(guild, ch, db) {
  if (!ch || !ch.messages) return null;
  const fetched = await ch.messages.fetch({ limit: 100 }).catch(() => null);
  if (!fetched) return null;
  const msgs = [...fetched.values()].reverse();
  const lines = msgs.map(m => {
    const ts = new Date(m.createdTimestamp).toISOString();
    const author = `${m.author?.tag || 'Unknown'} (${m.author?.id || ''})`;
    const body = (m.content || '').replace(/\r?\n/g, ' ');
    const att = m.attachments?.size ? ` [attachments: ${[...m.attachments.values()].map(a => a.url).join(', ')}]` : '';
    return `[${ts}] ${author}: ${body}${att}`;
  });
  const content = lines.join('\n') || 'لا توجد رسائل مسجلة.';
  const fileName = `transcript-${ch.id}-${Date.now()}.txt`;
  const filePath = path.join(DATA_DIR, fileName);
  fs.writeFileSync(filePath, content, 'utf8');
  if (db?.tickets?.logChannelId) {
    const logCh = await guild.channels.fetch(db.tickets.logChannelId).catch(() => null);
    if (logCh && logCh.send) {
      await logCh.send({
        content: `📄 **ترانسكريبت التذكرة:** <#${ch.id}> (${msgs.length} رسالة)`,
        files: [{ attachment: filePath, name: fileName }]
      }).catch(() => null);
    }
  }
  return filePath;
}

async function sendTicketCloseConfirm(interaction, db, ch) {
  const targetCh = ch || interaction.channel;
  if (!targetCh) return;
  const meta = getOrInitTicketMeta(db, targetCh);
  const ownerMention = meta.ownerId ? `<@${meta.ownerId}>` : `<@${interaction.user.id}>`;
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`t_close_yes:${targetCh.id}`)
      .setLabel('نعم')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId(`t_close_no:${targetCh.id}`)
      .setLabel('لا')
      .setStyle(ButtonStyle.Secondary)
  );
  const payload = {
    content: `هل تود غلق التكت يا ${ownerMention}`,
    components: [row]
  };
  if (interaction.replied || interaction.deferred) {
    await targetCh.send(payload).catch(() => null);
  } else {
    await interaction.reply(payload).catch(() => null);
  }
}

async function lockTicketAndShowActions(guild, db, ch, closedByUserId) {
  if (!ch) return;
  const meta = getOrInitTicketMeta(db, ch);
  meta.closed = true;
  meta.closedBy = closedByUserId;
  const { root } = getGuildDb(guild.id, DEFAULT_TICKET_DB);
  saveGuildDb(guild.id, root, db);

  if (meta.ownerId) {
    await ch.permissionOverwrites.edit(meta.ownerId, {
      ViewChannel: true,
      SendMessages: false,
      ReadMessageHistory: true
    }).catch(() => null);
  }

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`t_del_confirm:${ch.id}`)
      .setLabel('حذف التكت')
      .setEmoji('🗑️')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId(`t_reopen:${ch.id}`)
      .setLabel('فتح تكت')
      .setEmoji('🔓')
      .setStyle(ButtonStyle.Secondary)
  );

  await ch.send({
    content: 'تم إغلاق التكت — يمكنك حذف التكت أو إعادة فتحه من هنا:',
    components: [row]
  }).catch(() => null);
}

async function sendTicketLog(guild, db, { title, description, color = 0x5865f2 }) {
  const logChannelId = db?.tickets?.logChannelId;
  if (!logChannelId || !guild) return;
  const logCh = await guild.channels.fetch(logChannelId).catch(() => null);
  if (!logCh || !logCh.send) return;
  await logCh.send(buildContainerMessage({
    title,
    description,
    accentColor: color
  })).catch(() => null);
}

function applyCtrlButtonStyleAndEmoji(btn, cfg, fallbackStyle) {
  const style = cfg?.color ? mapButtonStyle(cfg.color, fallbackStyle) : fallbackStyle;
  btn.setStyle(style);
  if (cfg && cfg.emoji !== undefined) {
    const em = String(cfg.emoji || '').trim();
    if (em && em.toLowerCase() !== 'none') btn.setEmoji(em);
  }
  return btn;
}

function buildTicketControlRows(ticketMeta, channelId, controlButtonsCfg = null) {
  const cfgMap = controlButtonsCfg || {};
  const claimedBy = ticketMeta?.claimedBy || '';

  const claimCfg = cfgMap.claim || {};
  const claimLabel = claimedBy
    ? (claimCfg.claimedLabel || 'تم الاستلام')
    : (claimCfg.label || 'استلام');
  const claimBtn = applyCtrlButtonStyleAndEmoji(
    new ButtonBuilder()
      .setCustomId(`t_claim:${channelId}`)
      .setLabel(String(claimLabel).slice(0, 80))
      .setDisabled(Boolean(claimedBy)),
    { ...claimCfg, color: claimedBy ? 'Secondary' : (claimCfg.color || 'Success'), emoji: claimCfg.emoji ?? '🙋' },
    claimedBy ? ButtonStyle.Secondary : ButtonStyle.Success
  );

  const closeCfg = cfgMap.close || {};
  const closeBtn = applyCtrlButtonStyleAndEmoji(
    new ButtonBuilder()
      .setCustomId(`t_close_ticket:${channelId}`)
      .setLabel(String(closeCfg.label || 'غلق').slice(0, 80)),
    { ...closeCfg, emoji: closeCfg.emoji ?? '🗑️' },
    ButtonStyle.Danger
  );

  const summonCfg = cfgMap.summon || {};
  const summonOwnerBtn = applyCtrlButtonStyleAndEmoji(
    new ButtonBuilder()
      .setCustomId(`t_summon:${channelId}`)
      .setLabel(String(summonCfg.label || 'استدعاء صاحب التذكرة').slice(0, 80)),
    { ...summonCfg, emoji: summonCfg.emoji ?? '📣' },
    ButtonStyle.Primary
  );

  const supportCfg = cfgMap.support || {};
  const requestSupportBtn = applyCtrlButtonStyleAndEmoji(
    new ButtonBuilder()
      .setCustomId(`t_support:${channelId}`)
      .setLabel(String(supportCfg.label || 'طلب الدعم').slice(0, 80)),
    { ...supportCfg, emoji: supportCfg.emoji ?? '🆘' },
    ButtonStyle.Secondary
  );

  const optionsCfg = cfgMap.options || {};
  const optionsBtn = applyCtrlButtonStyleAndEmoji(
    new ButtonBuilder()
      .setCustomId(`t_opts:${channelId}`)
      .setLabel(String(optionsCfg.label || 'خيارات التكت').slice(0, 80)),
    { ...optionsCfg, emoji: optionsCfg.emoji ?? '' },
    ButtonStyle.Secondary
  );

  const rows = [];
  const row1 = [];
  if (!claimCfg.hidden) row1.push(claimBtn);
  if (!closeCfg.hidden) row1.push(closeBtn);
  if (row1.length) rows.push(new ActionRowBuilder().addComponents(row1));

  const row2 = [];
  if (!summonCfg.hidden) row2.push(summonOwnerBtn);
  if (!supportCfg.hidden) row2.push(requestSupportBtn);
  if (row2.length) rows.push(new ActionRowBuilder().addComponents(row2));

  if (!optionsCfg.hidden) {
    rows.push(new ActionRowBuilder().addComponents(optionsBtn));
  }

  return rows;
}

function buildTicketPanelSelectRow(ticketsCfg) {
  const placeholderText = (ticketsCfg?.placeholder || 'دعم • WZ').slice(0, 150);
  const btns = Array.isArray(ticketsCfg?.buttons) ? ticketsCfg.buttons.slice(0, 25) : [];
  const menu = new StringSelectMenuBuilder()
    .setCustomId('t_open_select')
    .setPlaceholder(placeholderText);

  if (btns.length > 0) {
    btns.forEach((b, idx) => {
      const optLabel = (b.label && b.label !== 'none' ? String(b.label) : `قسم ${b.id || idx + 1}`).slice(0, 100);
      const opt = new StringSelectMenuOptionBuilder()
        .setLabel(optLabel)
        .setValue(String(b.id || idx + 1));
      const desc = b.description || (b.category ? `فتح تذكرة قسم ${b.category}` : 'اضغط لفتح تذكرة');
      if (desc) opt.setDescription(String(desc).slice(0, 100));
      if (b.emoji && String(b.emoji).trim().toLowerCase() !== 'none') {
        opt.setEmoji(String(b.emoji).trim());
      }
      menu.addOptions(opt);
    });
  } else {
    menu.addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('الدعم الفني')
        .setDescription('للاستفسارات اضغط/ي هنا')
        .setValue('default_support')
        .setEmoji('🎫')
    );
  }

  return new ActionRowBuilder().addComponents(menu);
}

const TICKET_OPTION_ITEMS = [
  { value: 'come', label: 'Come', description: 'استدعاء صاحب التذكرة', emoji: '📣' },
  { value: 'add', label: 'Add', description: 'اضافت عضو لي تذكرة', emoji: '➕' },
  { value: 'remove', label: 'Remove', description: 'إزالة عضو من التذكرة', emoji: '➖' },
  { value: 'rename', label: 'Rename', description: 'تغيير اسم التذكرة', emoji: '✏️' },
  { value: 'rating', label: 'Rating', description: 'تقييم مستلم التكت', emoji: '⭐' },
  { value: 'close', label: 'Close', description: 'غلق التذكرة', emoji: '🔒' },
  { value: 'unclaim', label: 'Unclaim', description: 'إلغاء استلام التكت', emoji: '❌' },
  { value: 'restart', label: 'Restart', description: 'إعادة تحميل القائمة', emoji: '🔄' }
];

function buildTicketOptionsMenuRow(channelId, hiddenOptions = []) {
  const hiddenSet = new Set((hiddenOptions || []).map(v => String(v).toLowerCase()));
  let visibleItems = TICKET_OPTION_ITEMS.filter(item => !hiddenSet.has(item.value.toLowerCase()));
  if (visibleItems.length === 0) {
    visibleItems = [TICKET_OPTION_ITEMS.find(i => i.value === 'close') || TICKET_OPTION_ITEMS[0]];
  }
  const menu = new StringSelectMenuBuilder()
    .setCustomId(`t_menu:${channelId}`)
    .setPlaceholder('خيارات التكت')
    .addOptions(
      visibleItems.map(item => {
        const opt = new StringSelectMenuOptionBuilder()
          .setLabel(item.label)
          .setDescription(item.description)
          .setValue(item.value);
        if (item.emoji) opt.setEmoji(item.emoji);
        return opt;
      })
    );
  return new ActionRowBuilder().addComponents(menu);
}

const commands = [
  // ==================== أوامر التذاكر والرتب بالإيموجي ====================
  new SlashCommandBuilder().setName('التذاكر-لوحة').setDescription('إرسال لوحة التذاكر').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(o => o.setName('title').setDescription('عنوان اختياري').setRequired(false))
    .addStringOption(o => o.setName('layout').setDescription('stacked (فوق بعض) أو inline (جنب بعض)').setRequired(false))
    .addChannelOption(o => o.setName('log_channel').setDescription('روم لوق التذاكر (فتح / استلام / إغلاق)').setRequired(false)),
  new SlashCommandBuilder().setName('التذاكر-تعديل').setDescription('تعديل عنوان ووصف ولون وروم لوق وكاتيجوري التذاكر').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(o => o.setName('title').setDescription('العنوان الجديد').setRequired(false))
    .addStringOption(o => o.setName('description').setDescription('الوصف الجديد').setRequired(false))
    .addStringOption(o => o.setName('color').setDescription('لون الإطار (#hex أو red/blue/green/gold/purple/black)').setRequired(false))
    .addChannelOption(o => o.setName('log_channel').setDescription('تحديد روم لوق التذاكر').setRequired(false))
    .addStringOption(o => o.setName('category_id').setDescription('آيدي الكاتيجوري الافتراضي لفتح التكتات داخله (أو none)').setRequired(false)),
  new SlashCommandBuilder().setName('التذاكر-تعديل-بنر').setDescription('تعيين أو إزالة صورة بنر لوحة التذاكر').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(o => o.setName('url').setDescription('رابط الصورة أو none لإزالتها').setRequired(true)),
  new SlashCommandBuilder().setName('التذاكر-اضافة-زر').setDescription('إضافة زر فتح تذكرة مخصص مع رتبة الدعم والكاتيجوري').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(o => o.setName('label').setDescription('اسم الزر أو none').setRequired(true))
    .addStringOption(o => o.setName('category').setDescription('اسم القسم عند الفتح (مثل: الدعم الفني أو الإدارة العليا)').setRequired(false))
    .addStringOption(o => o.setName('emoji').setDescription('إيموجي').setRequired(false))
    .addStringOption(o => o.setName('color').setDescription('Primary / Success / Danger / Secondary').setRequired(false))
    .addRoleOption(o => o.setName('role').setDescription('رتبة الدعم الخاصة بهذا القسم').setRequired(false))
    .addStringOption(o => o.setName('category_id').setDescription('آيدي الكاتيجوري الذي يظهر فيه هذا التكت عند الفتح').setRequired(false)),
  new SlashCommandBuilder().setName('التذاكر-تعديل-زر').setDescription('تعديل اسم أو إيموجي أو لون أو قسم أو كاتيجوري زر تذكرة').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(o => o.setName('num').setDescription('رقم الزر').setRequired(true))
    .addStringOption(o => o.setName('label').setDescription('الاسم الجديد للزر').setRequired(false))
    .addStringOption(o => o.setName('emoji').setDescription('الإيموجي الجديد أو none لإزالته').setRequired(false))
    .addStringOption(o => o.setName('category').setDescription('اسم القسم الجديد').setRequired(false))
    .addStringOption(o => o.setName('color').setDescription('Primary / Success / Danger / Secondary').setRequired(false))
    .addRoleOption(o => o.setName('role').setDescription('رتبة الدعم الجديدة').setRequired(false))
    .addStringOption(o => o.setName('category_id').setDescription('آيدي الكاتيجوري الجديد لهذا التكت (أو none)').setRequired(false)),
  new SlashCommandBuilder().setName('التذاكر-حذف-زر').setDescription('حذف زر من لوحة التذاكر').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(o => o.setName('num').setDescription('رقم الزر').setRequired(true)),
  new SlashCommandBuilder().setName('التذاكر-حذف-خيار').setDescription('حذف/إخفاء خيار من قائمة خيارات التكت').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(o => o.setName('option').setDescription('اسم الخيار').setRequired(true))
    .addBooleanOption(o => o.setName('restore').setDescription('true لإعادة إظهار الخيار المحذوف').setRequired(false)),
  new SlashCommandBuilder().setName('التذاكر-تحكم-زر').setDescription('تعديل أو إخفاء/حذف أزرار التحكم أو خيارات التكت').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(o => o.setName('btn').setDescription('اسم الزر أو الخيار').setRequired(true))
    .addStringOption(o => o.setName('label').setDescription('الاسم الجديد').setRequired(false))
    .addStringOption(o => o.setName('emoji').setDescription('الإيموجي الجديد').setRequired(false))
    .addStringOption(o => o.setName('color').setDescription('اللون').setRequired(false))
    .addBooleanOption(o => o.setName('hidden').setDescription('إخفاء أو إظهار').setRequired(false)),
  new SlashCommandBuilder().setName('التذاكر-احصائيات').setDescription('إحصائيات التذاكر').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName('التذاكر-نسخ-محادثة').setDescription('حفظ نسخة محادثة للتذكرة الحالية').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  new SlashCommandBuilder().setName('التذاكر-مساعدة').setDescription('عرض شرح وأوامر نظام التذاكر'),
  new SlashCommandBuilder().setName('رتبة-ايمباد').setDescription('إرسال إيمباد بإيموجي يعطي رتبة عند التفاعل').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(o => o.setName('title').setDescription('عنوان الإيمباد').setRequired(true))
    .addStringOption(o => o.setName('emoji').setDescription('الإيموجي').setRequired(true))
    .addRoleOption(o => o.setName('role').setDescription('الرتبة').setRequired(true))
    .addStringOption(o => o.setName('description').setDescription('الوصف').setRequired(false))
    .addStringOption(o => o.setName('image').setDescription('رابط الصورة').setRequired(false))
    .addStringOption(o => o.setName('color').setDescription('اللون').setRequired(false)),

  // ==================== 20 أمر إداري سلاش ====================
  new SlashCommandBuilder().setName('حذف').setDescription('حذف عدد من الرسائل').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(o => o.setName('العدد').setDescription('عدد الرسائل (1-100)').setMinValue(1).setMaxValue(100).setRequired(true)),
  new SlashCommandBuilder().setName('طرد').setDescription('طرد عضو من السيرفر').setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption(o => o.setName('العضو').setDescription('العضو').setRequired(true))
    .addStringOption(o => o.setName('السبب').setDescription('السبب').setRequired(false)),
  new SlashCommandBuilder().setName('باند').setDescription('حظر عضو من السيرفر').setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption(o => o.setName('العضو').setDescription('العضو').setRequired(true))
    .addStringOption(o => o.setName('السبب').setDescription('السبب').setRequired(false)),
  new SlashCommandBuilder().setName('فك-باند').setDescription('فك الحظر عن عضو بآيديه').setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addStringOption(o => o.setName('ايدي').setDescription('آيدي العضو').setRequired(true))
    .addStringOption(o => o.setName('السبب').setDescription('السبب').setRequired(false)),
  new SlashCommandBuilder().setName('تايم').setDescription('إعطاء تايم أوت لعضو').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('العضو').setDescription('العضو').setRequired(true))
    .addStringOption(o => o.setName('المدة').setDescription('مثال: 10m أو 1h أو 1d').setRequired(true))
    .addStringOption(o => o.setName('السبب').setDescription('السبب').setRequired(false)),
  new SlashCommandBuilder().setName('فك-تايم').setDescription('إزالة التايم أوت عن عضو').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('العضو').setDescription('العضو').setRequired(true)),
  new SlashCommandBuilder().setName('تحذير').setDescription('إعطاء تحذير لعضو').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('العضو').setDescription('العضو').setRequired(true))
    .addStringOption(o => o.setName('السبب').setDescription('سبب التحذير').setRequired(true)),
  new SlashCommandBuilder().setName('تحذيرات').setDescription('عرض تحذيرات عضو').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('العضو').setDescription('العضو').setRequired(true)),
  new SlashCommandBuilder().setName('مسح-تحذيرات').setDescription('مسح تحذيرات عضو').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('العضو').setDescription('العضو').setRequired(true)),
  new SlashCommandBuilder().setName('قفل').setDescription('قفل الروم الحالي').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addStringOption(o => o.setName('السبب').setDescription('السبب').setRequired(false)),
  new SlashCommandBuilder().setName('فتح').setDescription('فتح الروم الحالي').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  new SlashCommandBuilder().setName('بطء').setDescription('تحديد وضع البطء (Slowmode) للروم').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addIntegerOption(o => o.setName('الثواني').setDescription('0 لإلغاء البطء، حتى 21600').setMinValue(0).setMaxValue(21600).setRequired(true)),
  new SlashCommandBuilder().setName('تغيير-اسم').setDescription('تغيير لقب عضو في السيرفر').setDefaultMemberPermissions(PermissionFlagsBits.ManageNicknames)
    .addUserOption(o => o.setName('العضو').setDescription('العضو').setRequired(true))
    .addStringOption(o => o.setName('الاسم').setDescription('اللقب الجديد').setRequired(true)),
  new SlashCommandBuilder().setName('اعطاء-رتبة').setDescription('إعطاء رتبة لعضو').setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addUserOption(o => o.setName('العضو').setDescription('العضو').setRequired(true))
    .addRoleOption(o => o.setName('الرتبة').setDescription('الرتبة').setRequired(true)),
  new SlashCommandBuilder().setName('سحب-رتبة').setDescription('سحب رتبة من عضو').setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addUserOption(o => o.setName('العضو').setDescription('العضو').setRequired(true))
    .addRoleOption(o => o.setName('الرتبة').setDescription('الرتبة').setRequired(true)),
  new SlashCommandBuilder().setName('سحب-عضو').setDescription('نقل/سحب عضو إلى روم صوتي').setDefaultMemberPermissions(PermissionFlagsBits.MoveMembers)
    .addUserOption(o => o.setName('العضو').setDescription('العضو').setRequired(true))
    .addChannelOption(o => o.setName('الروم').setDescription('الروم الصوتي').addChannelTypes(ChannelType.GuildVoice).setRequired(true)),
  new SlashCommandBuilder().setName('معلومات-عضو').setDescription('عرض معلومات عضو').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('العضو').setDescription('العضو').setRequired(true)),
  new SlashCommandBuilder().setName('معلومات-السيرفر').setDescription('عرض معلومات السيرفر').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName('تصفير-روم').setDescription('إعادة إنشاء الروم الحالي (Nuke)').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  new SlashCommandBuilder().setName('ارسال').setDescription('إرسال رسالة باسم البوت في روم').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption(o => o.setName('الرسالة').setDescription('نص الرسالة').setRequired(true))
    .addChannelOption(o => o.setName('الروم').setDescription('الروم المستهدف').setRequired(false)),

  // ==================== 10 أوامر سلاش لنظام عرض المنتجات ====================
  new SlashCommandBuilder().setName('عرض-منتج').setDescription('نشر منتج واحد').setDefaultMemberPermissions(PermissionFlagsBits.SendMessages)
    .addStringOption(o => o.setName('العنوان').setDescription('عنوان المنتج').setRequired(true))
    .addStringOption(o => o.setName('السعر').setDescription('سعر المنتج (مثال: 10$ أو 50 ريال)').setRequired(true))
    .addStringOption(o => o.setName('المنتج').setDescription('نوع المنتج أو رابط أيقونته').setRequired(false))
    .addStringOption(o => o.setName('الصورة').setDescription('رابط صورة المنتج').setRequired(false))
    .addStringOption(o => o.setName('اللون').setDescription('لون الإيمباد (#hex أو red/blue/green/gold/purple)').setRequired(false))
    .addStringOption(o => o.setName('التفاصيل').setDescription('وصف وتفاصيل المنتج').setRequired(false))
    .addStringOption(o => o.setName('الكمية').setDescription('الكمية المتوفرة').setRequired(false))
    .addStringOption(o => o.setName('الضمان').setDescription('مدة الضمان أو الشروط').setRequired(false))
    .addStringOption(o => o.setName('طرق-الدفع').setDescription('طرق الدفع المتاحة').setRequired(false))
    .addChannelOption(o => o.setName('الروم').setDescription('روم نشر المنتج').setRequired(false)),
  new SlashCommandBuilder().setName('عرض-منتجات').setDescription('نشر أكثر من منتج دفعة واحدة').setDefaultMemberPermissions(PermissionFlagsBits.SendMessages)
    .addStringOption(o => o.setName('المنتجات').setDescription('مثال: حساب 1:10$ | اشتراك 2:25$').setRequired(true))
    .addStringOption(o => o.setName('اللون').setDescription('لون موحد للإيمبادات').setRequired(false))
    .addStringOption(o => o.setName('الضمان').setDescription('ضمان موحد').setRequired(false))
    .addStringOption(o => o.setName('طرق-الدفع').setDescription('طرق دفع موحدة').setRequired(false))
    .addChannelOption(o => o.setName('الروم').setDescription('روم النشر').setRequired(false)),
  new SlashCommandBuilder().setName('تعديل-منتج').setDescription('تعديل منتج محفوظ بالآيدي').setDefaultMemberPermissions(PermissionFlagsBits.SendMessages)
    .addStringOption(o => o.setName('رقم_المنتج').setDescription('آيدي/رقم المنتج').setRequired(true))
    .addStringOption(o => o.setName('العنوان').setDescription('العنوان الجديد').setRequired(false))
    .addStringOption(o => o.setName('السعر').setDescription('السعر الجديد').setRequired(false))
    .addStringOption(o => o.setName('المنتج').setDescription('المنتج الجديد').setRequired(false))
    .addStringOption(o => o.setName('الصورة').setDescription('رابط الصورة الجديد').setRequired(false))
    .addStringOption(o => o.setName('اللون').setDescription('اللون الجديد').setRequired(false))
    .addStringOption(o => o.setName('التفاصيل').setDescription('التفاصيل الجديدة').setRequired(false))
    .addStringOption(o => o.setName('الكمية').setDescription('الكمية الجديدة').setRequired(false))
    .addStringOption(o => o.setName('الضمان').setDescription('الضمان الجديد').setRequired(false))
    .addStringOption(o => o.setName('طرق-الدفع').setDescription('طرق الدفع الجديدة').setRequired(false)),
  new SlashCommandBuilder().setName('تعديل-لون-منتج').setDescription('تغيير لون إيمباد منتج محفوظ').setDefaultMemberPermissions(PermissionFlagsBits.SendMessages)
    .addStringOption(o => o.setName('رقم_المنتج').setDescription('رقم المنتج').setRequired(true))
    .addStringOption(o => o.setName('اللون').setDescription('#hex أو red/blue/green/gold/purple/black').setRequired(true)),
  new SlashCommandBuilder().setName('تعديل-كمية-منتج').setDescription('تحديث كمية أو توفر منتج').setDefaultMemberPermissions(PermissionFlagsBits.SendMessages)
    .addStringOption(o => o.setName('رقم_المنتج').setDescription('رقم المنتج').setRequired(true))
    .addStringOption(o => o.setName('الكمية').setDescription('مثال: 5 أو نفذت الكمية').setRequired(true)),
  new SlashCommandBuilder().setName('حذف-منتج').setDescription('حذف منتج محفوظ بالآيدي').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption(o => o.setName('رقم_المنتج').setDescription('آيدي/رقم المنتج').setRequired(true)),
  new SlashCommandBuilder().setName('قائمة-المنتجات').setDescription('عرض المنتجات المحفوظة في السيرفر').setDefaultMemberPermissions(PermissionFlagsBits.SendMessages),
  new SlashCommandBuilder().setName('بحث-منتج').setDescription('البحث عن منتج بالاسم أو الرقم').setDefaultMemberPermissions(PermissionFlagsBits.SendMessages)
    .addStringOption(o => o.setName('كلمة').setDescription('اسم أو رقم المنتج').setRequired(true)),
  new SlashCommandBuilder().setName('نقل-منتج').setDescription('نقل منشور منتج إلى روم آخر').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption(o => o.setName('رقم_المنتج').setDescription('رقم المنتج').setRequired(true))
    .addChannelOption(o => o.setName('الروم').setDescription('الروم الجديد').setRequired(true)),
  new SlashCommandBuilder().setName('تكرار-منتج').setDescription('إنشاء نسخة جديدة من منتج موجود').setDefaultMemberPermissions(PermissionFlagsBits.SendMessages)
    .addStringOption(o => o.setName('رقم_المنتج').setDescription('رقم المنتج الأصلي').setRequired(true))
    .addStringOption(o => o.setName('السعر').setDescription('سعر النسخة الجديدة').setRequired(false))
    .addChannelOption(o => o.setName('الروم').setDescription('روم النشر').setRequired(false)),
  new SlashCommandBuilder().setName('خاص').setDescription('إرسال رسالة بالخاص باسم البوت لعضو أو رتبة كاملة').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(o => o.setName('الرسالة').setDescription('نص الرسالة التي ستُرسل بالخاص').setRequired(true))
    .addUserOption(o => o.setName('العضو').setDescription('إرسال لعضو محدد').setRequired(false))
    .addRoleOption(o => o.setName('الرتبة').setDescription('إرسال لجميع أعضاء رتبة كاملة').setRequired(false))
    .addStringOption(o => o.setName('العنوان').setDescription('عنوان إيمباد اختياري').setRequired(false))
    .addStringOption(o => o.setName('الصورة').setDescription('رابط صورة اختياري').setRequired(false))
    .addStringOption(o => o.setName('اللون').setDescription('لون الإيمباد (#hex أو red/blue/green/gold/purple)').setRequired(false))
];

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessageReactions
  ],
  partials: [Partials.Message, Partials.Reaction, Partials.User]
});

client.once(Events.ClientReady, async (c) => {
  console.log(`[WZ Bot] متصل باسم: ${c.user.tag} | إجمالي الأوامر: ${commands.length}`);
  if (!TOKEN || TOKEN === 'PUT_YOUR_NEW_TOKEN_HERE_AFTER_RESET') return;
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  const body = commands.map((cmd) => (typeof cmd.toJSON === 'function' ? cmd.toJSON() : cmd));
  try {
    if (GUILD_ID) {
      await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body });
    } else {
      await rest.put(Routes.applicationCommands(CLIENT_ID), { body });
    }
  } catch (err) {
    console.error('[Register Error]', err.message);
  }
});

client.on(Events.MessageReactionAdd, async (reaction, user) => {
  if (user.bot) return;
  if (reaction.partial) await reaction.fetch().catch(() => null);
  const rr = loadRR();
  const cfg = rr[reaction.message.id];
  if (!cfg) return;
  if (normalizeEmojiKey(reaction) !== cfg.emojiKey) return;

  const guild = reaction.message.guild;
  if (!guild) return;
  const member = await guild.members.fetch(user.id).catch(() => null);
  if (member) await member.roles.add(cfg.roleId, 'Reaction Role').catch(() => null);
});

client.on(Events.MessageReactionRemove, async (reaction, user) => {
  if (user.bot) return;
  if (reaction.partial) await reaction.fetch().catch(() => null);
  const rr = loadRR();
  const cfg = rr[reaction.message.id];
  if (!cfg) return;
  if (normalizeEmojiKey(reaction) !== cfg.emojiKey) return;

  const guild = reaction.message.guild;
  if (!guild) return;
  const member = await guild.members.fetch(user.id).catch(() => null);
  if (member) await member.roles.remove(cfg.roleId, 'Reaction Role Removed').catch(() => null);
});

function buildProductEmbed(product) {
  const productLabel = product.productItem || product.nitro || '';
  const embed = new EmbedBuilder()
    .setTitle(product.title)
    .setColor(product.color || 0x2b2d31)
    .setFooter({ text: `رقم المنتج: ${product.id} • البائع: ${product.sellerTag}` });

  if (product.description) embed.setDescription(product.description);
  if (productLabel && productLabel.startsWith('http')) embed.setThumbnail(productLabel);
  if (product.image) embed.setImage(product.image);

  const fields = [];
  if (product.price) fields.push({ name: '💰 السعر', value: product.price, inline: true });
  if (productLabel) fields.push({ name: '🛍️ المنتج', value: productLabel, inline: true });
  if (product.quantity) fields.push({ name: '📦 الكمية', value: product.quantity, inline: true });
  if (product.warranty) fields.push({ name: '🛡️ الضمان', value: product.warranty, inline: true });
  if (product.payment) fields.push({ name: '💳 طرق الدفع', value: product.payment, inline: true });
  if (fields.length) embed.addFields(fields);

  return embed;
}

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.guild) return;

  try {
    const { root, db } = getGuildDb(interaction.guild.id, DEFAULT_TICKET_DB);
    db.tickets = { ...DEFAULT_TICKET_DB.tickets, ...(db.tickets || {}) };

    // ==================== اختيار قسم لفتح تذكرة ====================
    if (interaction.isStringSelectMenu() && interaction.customId === 't_open_select') {
      const val = interaction.values?.[0] || 'default_support';
      const btnCfg = (db.tickets.buttons || []).find(b => String(b.id) === String(val)) || { label: 'الدعم الفني', category: 'الدعم الفني' };
      const categoryId = resolveCategoryId(interaction.guild, btnCfg.categoryId || db.tickets.defaultCategoryId);
      const overwrites = [
        { id: interaction.guild.id, deny: [PermissionFlagsBits.ViewChannel] },
        { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] }
      ];
      if (btnCfg.roleId && interaction.guild.roles.cache.has(btnCfg.roleId)) {
        overwrites.push({ id: btnCfg.roleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] });
      }
      const ticketCh = await interaction.guild.channels.create({
        name: `ticket-${interaction.user.username.slice(0, 12)}-${Math.floor(Math.random() * 900 + 100)}`,
        type: ChannelType.GuildText,
        parent: categoryId || undefined,
        topic: `owner:${interaction.user.id} | supportRole:${btnCfg.roleId || ''}`,
        permissionOverwrites: overwrites
      }).catch(() => null);
      if (!ticketCh) return interaction.reply({ content: '❌ تعذر إنشاء روم التذكرة، تحقق من صلاحيات البوت.', flags: MessageFlags.Ephemeral });

      db.tickets.totalOpened = (Number(db.tickets.totalOpened) || 0) + 1;
      const meta = getOrInitTicketMeta(db, ticketCh);
      meta.ownerId = interaction.user.id;
      meta.supportRoleId = btnCfg.roleId || '';
      saveGuildDb(interaction.guild.id, root, db);

      const ctrlRows = buildTicketControlRows(meta, ticketCh.id, db.tickets.controlButtons);
      await ticketCh.send(buildContainerMessage({
        title: `🎫 تذكرة ${btnCfg.category || btnCfg.label || 'الدعم الفني'}`,
        description: `أهلاً بك <@${interaction.user.id}>!\nيرجى كتابة استفسارك وسيرد عليك فريق الدعم قريباً.${btnCfg.roleId ? `\n\n<@&${btnCfg.roleId}>` : ''}`,
        accentColor: 0x5865f2,
        rows: ctrlRows
      })).catch(() => null);

      await sendTicketLog(interaction.guild, db, {
        title: '🎫 فتح تذكرة جديدة',
        description: `• الروم: <#${ticketCh.id}>\n• العضو: <@${interaction.user.id}>\n• القسم: **${btnCfg.category || btnCfg.label || 'الدعم الفني'}**`,
        color: 0x57f287
      });

      return interaction.reply({ content: `✅ تم فتح تذكرتك في <#${ticketCh.id}>.`, flags: MessageFlags.Ephemeral });
    }

    // ==================== أزرار التحكم داخل التذكرة ====================
    if (interaction.isButton()) {
      const cid = interaction.customId;
      if (cid.startsWith('t_claim:')) {
        const chId = cid.split(':')[1];
        const ch = interaction.guild.channels.cache.get(chId) || interaction.channel;
        const meta = getOrInitTicketMeta(db, ch);
        if (meta.claimedBy) return interaction.reply({ content: `❌ التذكرة مستلمة بالفعل من <@${meta.claimedBy}>.`, flags: MessageFlags.Ephemeral });
        meta.claimedBy = interaction.user.id;
        saveGuildDb(interaction.guild.id, root, db);
        await interaction.reply({ content: `🙋 تم استلام التذكرة بواسطة <@${interaction.user.id}>.` }).catch(() => null);
        return;
      }
      if (cid.startsWith('t_close_ticket:')) return sendTicketCloseConfirm(interaction, db, interaction.channel);
      if (cid.startsWith('t_close_yes:')) {
        await interaction.reply({ content: '🔒 جاري إغلاق التذكرة...' }).catch(() => null);
        await lockTicketAndShowActions(interaction.guild, db, interaction.channel, interaction.user.id);
        saveGuildDb(interaction.guild.id, root, db);
        return;
      }
      if (cid.startsWith('t_close_no:')) return interaction.update({ content: '✅ تم إلغاء إغلاق التذكرة.', components: [] }).catch(() => null);
      if (cid.startsWith('t_del_confirm:')) {
        await exportTicketTranscript(interaction.guild, interaction.channel, db).catch(() => null);
        await interaction.reply({ content: '🗑️ سيتم حذف التذكرة خلال 3 ثوانٍ...' }).catch(() => null);
        setTimeout(() => interaction.channel.delete().catch(() => null), 3000);
        return;
      }
      if (cid.startsWith('t_reopen:')) {
        const meta = getOrInitTicketMeta(db, interaction.channel);
        meta.closed = false;
        saveGuildDb(interaction.guild.id, root, db);
        if (meta.ownerId) {
          await interaction.channel.permissionOverwrites.edit(meta.ownerId, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true }).catch(() => null);
        }
        return interaction.reply({ content: '🔓 تمت إعادة فتح التذكرة.' }).catch(() => null);
      }
      if (cid.startsWith('t_summon:')) {
        const meta = getOrInitTicketMeta(db, interaction.channel);
        return interaction.reply({ content: `📣 <@${meta.ownerId || interaction.user.id}> يرجى مراجعة التذكرة.` }).catch(() => null);
      }
      if (cid.startsWith('t_support:')) {
        const meta = getOrInitTicketMeta(db, interaction.channel);
        const ping = meta.supportRoleId ? `<@&${meta.supportRoleId}>` : 'فريق الدعم';
        return interaction.reply({ content: `🆘 تم طلب ${ping} للتواجد في التذكرة.` }).catch(() => null);
      }
      if (cid.startsWith('t_opts:')) {
        return interaction.reply({
          content: 'اختر الإجراء المطلوب:',
          components: [buildTicketOptionsMenuRow(interaction.channel.id, db.tickets.hiddenOptions)],
          flags: MessageFlags.Ephemeral
        }).catch(() => null);
      }
      if (cid.startsWith('t_rate:')) {
        const [, chId, stars] = cid.split(':');
        const ch = interaction.guild.channels.cache.get(chId) || interaction.channel;
        const meta = getOrInitTicketMeta(db, ch);
        await sendTicketLog(interaction.guild, db, {
          title: '⭐ تقييم تذكرة جديد',
          description: `• الروم: <#${ch.id}>\n• المقيّم: <@${interaction.user.id}>\n• المستلم: ${meta.claimedBy ? `<@${meta.claimedBy}>` : 'غير محدد'}\n• التقييم: **${stars}/5**`,
          color: 0xfee75c
        });
        return interaction.update({ content: `✅ شكراً لتقييمك (**${stars}/5**)!`, components: [] }).catch(() => null);
      }
    }

    // ==================== قائمة خيارات التكت ====================
    if (interaction.isStringSelectMenu() && interaction.customId.startsWith('t_menu:')) {
      const val = interaction.values?.[0];
      const meta = getOrInitTicketMeta(db, interaction.channel);
      if (val === 'close') return sendTicketCloseConfirm(interaction, db, interaction.channel);
      if (val === 'come') return interaction.reply({ content: `📣 <@${meta.ownerId || interaction.user.id}> يرجى مراجعة التذكرة.` });
      if (val === 'unclaim') {
        meta.claimedBy = '';
        saveGuildDb(interaction.guild.id, root, db);
        return interaction.reply({ content: '❌ تم إلغاء استلام التذكرة.' });
      }
      if (val === 'add') {
        const modal = new ModalBuilder().setCustomId(`t_add_modal:${interaction.channel.id}`).setTitle('إضافة عضو للتذكرة')
          .addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('user_id').setLabel('آيدي العضو').setStyle(TextInputStyle.Short).setRequired(true)));
        return interaction.showModal(modal);
      }
      if (val === 'remove') {
        const modal = new ModalBuilder().setCustomId(`t_remove_modal:${interaction.channel.id}`).setTitle('إزالة عضو من التذكرة')
          .addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('user_id').setLabel('آيدي العضو').setStyle(TextInputStyle.Short).setRequired(true)));
        return interaction.showModal(modal);
      }
      if (val === 'rename') {
        const modal = new ModalBuilder().setCustomId(`t_rename_modal:${interaction.channel.id}`).setTitle('تغيير اسم التذكرة')
          .addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('new_name').setLabel('الاسم الجديد').setStyle(TextInputStyle.Short).setRequired(true)));
        return interaction.showModal(modal);
      }
      if (val === 'rating') {
        const rateRow = new ActionRowBuilder().addComponents(
          [1, 2, 3, 4, 5].map(n => new ButtonBuilder().setCustomId(`t_rate:${interaction.channel.id}:${n}`).setLabel(`${n} ⭐`).setStyle(n >= 4 ? ButtonStyle.Success : (n === 3 ? ButtonStyle.Primary : ButtonStyle.Secondary)))
        );
        return interaction.reply({ content: '⭐ قيّم خدمة التذكرة:', components: [rateRow], flags: MessageFlags.Ephemeral });
      }
      if (val === 'restart') {
        return interaction.update({ content: '🔄 تم تحديث قائمة خيارات التكت:', components: [buildTicketOptionsMenuRow(interaction.channel.id, db.tickets.hiddenOptions)] }).catch(() => null);
      }
      return interaction.reply({ content: `✅ تم تنفيذ الخيار: **${val}**`, flags: MessageFlags.Ephemeral });
    }

    // ==================== Modals التذكرة ====================
    if (interaction.isModalSubmit() && interaction.customId.startsWith('t_add_modal:')) {
      const rawId = interaction.fields.getTextInputValue('user_id').trim().replace(/\D/g, '');
      if (!rawId) return interaction.reply({ content: '❌ آيدي غير صحيح.', flags: MessageFlags.Ephemeral });
      await interaction.channel.permissionOverwrites.edit(rawId, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true }).catch(() => null);
      return interaction.reply({ content: `➕ تمت إضافة <@${rawId}> إلى التذكرة.` });
    }
    if (interaction.isModalSubmit() && interaction.customId.startsWith('t_remove_modal:')) {
      const rawId = interaction.fields.getTextInputValue('user_id').trim().replace(/\D/g, '');
      if (!rawId) return interaction.reply({ content: '❌ آيدي غير صحيح.', flags: MessageFlags.Ephemeral });
      await interaction.channel.permissionOverwrites.delete(rawId).catch(() => null);
      return interaction.reply({ content: `➖ تمت إزالة <@${rawId}> من التذكرة.` });
    }
    if (interaction.isModalSubmit() && interaction.customId.startsWith('t_rename_modal:')) {
      const newName = interaction.fields.getTextInputValue('new_name').trim().slice(0, 90);
      if (!newName) return interaction.reply({ content: '❌ اسم غير صالح.', flags: MessageFlags.Ephemeral });
      const ok = await interaction.channel.setName(newName).catch(() => null);
      if (!ok) return interaction.reply({ content: '❌ تعذر تغيير اسم التذكرة.', flags: MessageFlags.Ephemeral });
      return interaction.reply({ content: `✏️ تم تغيير اسم التذكرة إلى **${newName}**.` });
    }

    // ==================== أوامر السلاش ====================
    if (!interaction.isChatInputCommand()) return;
    const cmd = interaction.commandName;

    // --- رتبة-ايمباد ---
    if (cmd === 'رتبة-ايمباد') {
      const title = interaction.options.getString('title');
      const emojiInput = interaction.options.getString('emoji').trim();
      const role = interaction.options.getRole('role');
      const description = interaction.options.getString('description') || `اضغط على الإيموجي للحصول على رتبة ${role}`;
      const image = interaction.options.getString('image')?.trim() || '';
      const color = parseHexColor(interaction.options.getString('color'), 0x2b2d31);
      const embed = new EmbedBuilder().setTitle(title).setDescription(description).setColor(color);
      if (image) embed.setImage(image);
      const msg = await interaction.channel.send({ embeds: [embed] });
      await msg.react(emojiInput).catch(() => null);
      const customMatch = emojiInput.match(/^<a?:[\w-]+:(\d+)>$/);
      const rr = loadRR();
      rr[msg.id] = { guildId: interaction.guild.id, channelId: interaction.channel.id, emojiKey: customMatch ? customMatch[1] : emojiInput, roleId: role.id };
      saveRR(rr);
      return interaction.reply({ content: `✅ تم إرسال الإيمباد وربط ${emojiInput} برتبة ${role}.`, flags: MessageFlags.Ephemeral });
    }

    // --- أوامر التذاكر ---
    if (cmd === 'التذاكر-مساعدة') {
      return interaction.reply({ content: '🎫 أوامر التذاكر والرتب والمنتجات والإدارة مفعّلة بالكامل.', flags: MessageFlags.Ephemeral });
    }
    if (cmd === 'التذاكر-لوحة') {
      const title = interaction.options.getString('title');
      const logCh = interaction.options.getChannel('log_channel');
      if (title) db.tickets.title = title;
      if (logCh) db.tickets.logChannelId = logCh.id;
      saveGuildDb(interaction.guild.id, root, db);
      const row = buildTicketPanelSelectRow(db.tickets);
      await interaction.channel.send(buildContainerMessage({
        title: db.tickets.title,
        description: db.tickets.description,
        accentColor: typeof db.tickets.color === 'number' ? db.tickets.color : parseHexColor(db.tickets.color, 0x2b2d31),
        imageUrl: db.tickets.banner || '',
        rows: [row]
      }));
      return interaction.reply({ content: '✅ تم إرسال لوحة التذاكر.', flags: MessageFlags.Ephemeral });
    }
    if (cmd === 'التذاكر-تعديل') {
      const title = interaction.options.getString('title');
      const desc = interaction.options.getString('description');
      const color = interaction.options.getString('color');
      const logCh = interaction.options.getChannel('log_channel');
      const catId = interaction.options.getString('category_id');
      if (title !== null) db.tickets.title = title;
      if (desc !== null) db.tickets.description = desc;
      if (color !== null) db.tickets.color = parseHexColor(color, db.tickets.color || 0x2b2d31);
      if (logCh) db.tickets.logChannelId = logCh.id;
      if (catId !== null) db.tickets.defaultCategoryId = catId.toLowerCase() === 'none' ? '' : catId;
      saveGuildDb(interaction.guild.id, root, db);
      return interaction.reply({ content: '✅ تم تحديث إعدادات لوحة التذاكر.', flags: MessageFlags.Ephemeral });
    }
    if (cmd === 'التذاكر-تعديل-بنر') {
      const url = interaction.options.getString('url');
      db.tickets.banner = url.toLowerCase() === 'none' ? '' : url;
      saveGuildDb(interaction.guild.id, root, db);
      return interaction.reply({ content: '✅ تم تحديث بنر لوحة التذاكر.', flags: MessageFlags.Ephemeral });
    }
    if (cmd === 'التذاكر-اضافة-زر') {
      db.tickets.buttons = Array.isArray(db.tickets.buttons) ? db.tickets.buttons : [];
      const nextId = String(db.tickets.buttons.length + 1);
      const role = interaction.options.getRole('role');
      db.tickets.buttons.push({
        id: nextId,
        label: interaction.options.getString('label'),
        category: interaction.options.getString('category') || interaction.options.getString('label'),
        emoji: interaction.options.getString('emoji') || '',
        color: interaction.options.getString('color') || 'Secondary',
        roleId: role ? role.id : '',
        categoryId: interaction.options.getString('category_id') || ''
      });
      saveGuildDb(interaction.guild.id, root, db);
      return interaction.reply({ content: `✅ تمت إضافة قسم التذكرة رقم **${nextId}**.`, flags: MessageFlags.Ephemeral });
    }
    if (cmd === 'التذاكر-تعديل-زر') {
      const num = String(interaction.options.getString('num'));
      const btn = (db.tickets.buttons || []).find(b => String(b.id) === num);
      if (!btn) return interaction.reply({ content: '❌ الزر غير موجود.', flags: MessageFlags.Ephemeral });
      const label = interaction.options.getString('label');
      const emoji = interaction.options.getString('emoji');
      const category = interaction.options.getString('category');
      const color = interaction.options.getString('color');
      const role = interaction.options.getRole('role');
      const catId = interaction.options.getString('category_id');
      if (label !== null) btn.label = label;
      if (emoji !== null) btn.emoji = emoji.toLowerCase() === 'none' ? '' : emoji;
      if (category !== null) btn.category = category;
      if (color !== null) btn.color = color;
      if (role) btn.roleId = role.id;
      if (catId !== null) btn.categoryId = catId.toLowerCase() === 'none' ? '' : catId;
      saveGuildDb(interaction.guild.id, root, db);
      return interaction.reply({ content: `✅ تم تعديل زر التذكرة رقم **${num}**.`, flags: MessageFlags.Ephemeral });
    }
    if (cmd === 'التذاكر-حذف-زر') {
      const num = String(interaction.options.getString('num'));
      const idx = (db.tickets.buttons || []).findIndex(b => String(b.id) === num);
      if (idx === -1) return interaction.reply({ content: '❌ الزر غير موجود.', flags: MessageFlags.Ephemeral });
      db.tickets.buttons.splice(idx, 1);
      saveGuildDb(interaction.guild.id, root, db);
      return interaction.reply({ content: `🗑️ تم حذف زر التذكرة رقم **${num}**.`, flags: MessageFlags.Ephemeral });
    }
    if (cmd === 'التذاكر-حذف-خيار') {
      const opt = interaction.options.getString('option').trim().toLowerCase();
      const restore = Boolean(interaction.options.getBoolean('restore'));
      db.tickets.hiddenOptions = Array.isArray(db.tickets.hiddenOptions) ? db.tickets.hiddenOptions : [];
      if (restore) db.tickets.hiddenOptions = db.tickets.hiddenOptions.filter(x => x !== opt);
      else if (!db.tickets.hiddenOptions.includes(opt)) db.tickets.hiddenOptions.push(opt);
      saveGuildDb(interaction.guild.id, root, db);
      return interaction.reply({ content: restore ? `✅ تم إعادة إظهار \`${opt}\`.` : `✅ تم إخفاء \`${opt}\`.`, flags: MessageFlags.Ephemeral });
    }
    if (cmd === 'التذاكر-تحكم-زر') {
      const btnKey = interaction.options.getString('btn').trim().toLowerCase();
      db.tickets.controlButtons = db.tickets.controlButtons || {};
      db.tickets.controlButtons[btnKey] = db.tickets.controlButtons[btnKey] || {};
      const label = interaction.options.getString('label');
      const emoji = interaction.options.getString('emoji');
      const color = interaction.options.getString('color');
      const hidden = interaction.options.getBoolean('hidden');
      if (label !== null) db.tickets.controlButtons[btnKey].label = label;
      if (emoji !== null) db.tickets.controlButtons[btnKey].emoji = emoji;
      if (color !== null) db.tickets.controlButtons[btnKey].color = color;
      if (hidden !== null) db.tickets.controlButtons[btnKey].hidden = hidden;
      saveGuildDb(interaction.guild.id, root, db);
      return interaction.reply({ content: `✅ تم تحديث زر التحكم \`${btnKey}\`.`, flags: MessageFlags.Ephemeral });
    }
    if (cmd === 'التذاكر-نسخ-محادثة') {
      const res = await exportTicketTranscript(interaction.guild, interaction.channel, db);
      return interaction.reply({ content: res ? '✅ تم حفظ نسخة المحادثة.' : '❌ تعذر حفظ المحادثة.', flags: MessageFlags.Ephemeral });
    }
    if (cmd === 'التذاكر-احصائيات') {
      const activeList = Object.values(db.tickets.active || {});
      const openCount = activeList.filter(t => !t.closed).length;
      const claimedCount = activeList.filter(t => t.claimedBy).length;
      return interaction.reply({ content: `📊 المفتوحة: **${openCount}** | المستلمة: **${claimedCount}** | الإجمالي: **${Number(db.tickets.totalOpened) || 0}**`, flags: MessageFlags.Ephemeral });
    }

    // --- 20 أمر إداري ---
    if (cmd === 'حذف') {
      const count = interaction.options.getInteger('العدد');
      const deleted = await interaction.channel.bulkDelete(count, true).catch(() => null);
      return interaction.reply({ content: `🗑️ تم حذف **${deleted ? deleted.size : 0}** رسالة.`, flags: MessageFlags.Ephemeral });
    }
    if (cmd === 'طرد') {
      const user = interaction.options.getUser('العضو');
      const reason = interaction.options.getString('السبب') || 'بدون سبب';
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member) return interaction.reply({ content: '❌ العضو غير موجود.', flags: MessageFlags.Ephemeral });
      await member.kick(reason);
      return interaction.reply({ content: `👢 تم طرد ${user.tag} — السبب: ${reason}` });
    }
    if (cmd === 'باند') {
      const user = interaction.options.getUser('العضو');
      const reason = interaction.options.getString('السبب') || 'بدون سبب';
      await interaction.guild.members.ban(user.id, { reason });
      return interaction.reply({ content: `🔨 تم حظر ${user.tag} — السبب: ${reason}` });
    }
    if (cmd === 'فك-باند') {
      const userId = interaction.options.getString('ايدي').trim();
      const reason = interaction.options.getString('السبب') || 'فك حظر';
      await interaction.guild.members.unban(userId, reason);
      return interaction.reply({ content: `🔓 تم فك الحظر عن \`${userId}\`.` });
    }
    if (cmd === 'تايم') {
      const user = interaction.options.getUser('العضو');
      const durationStr = interaction.options.getString('المدة');
      const reason = interaction.options.getString('السبب') || 'بدون سبب';
      const ms = parseDurationToMs(durationStr);
      if (!ms) return interaction.reply({ content: '❌ صيغة المدة غير صحيحة (مثال: 10m، 1h، 1d).', flags: MessageFlags.Ephemeral });
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member) return interaction.reply({ content: '❌ العضو غير موجود.', flags: MessageFlags.Ephemeral });
      await member.timeout(ms, reason);
      return interaction.reply({ content: `⏱️ تم إعطاء تايم أوت لـ ${user.tag} (${durationStr}) — السبب: ${reason}` });
    }
    if (cmd === 'فك-تايم') {
      const user = interaction.options.getUser('العضو');
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member) return interaction.reply({ content: '❌ العضو غير موجود.', flags: MessageFlags.Ephemeral });
      await member.timeout(null);
      return interaction.reply({ content: `✅ تم إزالة التايم أوت عن ${user.tag}.` });
    }
    if (cmd === 'تحذير') {
      const user = interaction.options.getUser('العضو');
      const reason = interaction.options.getString('السبب');
      const warns = loadJson(MOD_FILE, {});
      warns[interaction.guild.id] = warns[interaction.guild.id] || {};
      warns[interaction.guild.id][user.id] = warns[interaction.guild.id][user.id] || [];
      warns[interaction.guild.id][user.id].push({ reason, by: interaction.user.id, at: Date.now() });
      saveJson(MOD_FILE, warns);
      return interaction.reply({ content: `⚠️ تم تحذير ${user.tag} — السبب: ${reason}` });
    }
    if (cmd === 'تحذيرات') {
      const user = interaction.options.getUser('العضو');
      const warns = loadJson(MOD_FILE, {});
      const list = warns[interaction.guild.id]?.[user.id] || [];
      if (!list.length) return interaction.reply({ content: `✅ لا توجد تحذيرات على ${user.tag}.`, flags: MessageFlags.Ephemeral });
      const lines = list.map((w, i) => `${i + 1}. ${w.reason} (بواسطة <@${w.by}>)`).join('\n');
      return interaction.reply({ content: `⚠️ **تحذيرات ${user.tag}:**\n${lines}`, flags: MessageFlags.Ephemeral });
    }
    if (cmd === 'مسح-تحذيرات') {
      const user = interaction.options.getUser('العضو');
      const warns = loadJson(MOD_FILE, {});
      if (warns[interaction.guild.id]?.[user.id]) delete warns[interaction.guild.id][user.id];
      saveJson(MOD_FILE, warns);
      return interaction.reply({ content: `🧹 تم مسح تحذيرات ${user.tag}.`, flags: MessageFlags.Ephemeral });
    }
    if (cmd === 'قفل') {
      const reason = interaction.options.getString('السبب') || 'مغلق';
      await interaction.channel.permissionOverwrites.edit(interaction.guild.id, { SendMessages: false });
      return interaction.reply({ content: `🔒 تم قفل الروم — السبب: ${reason}` });
    }
    if (cmd === 'فتح') {
      await interaction.channel.permissionOverwrites.edit(interaction.guild.id, { SendMessages: true });
      return interaction.reply({ content: '🔓 تم فتح الروم.' });
    }
    if (cmd === 'بطء') {
      const sec = interaction.options.getInteger('الثواني');
      await interaction.channel.setRateLimitPerUser(sec);
      return interaction.reply({ content: `🐢 تم تحديد وضع البطء إلى **${sec}** ثانية.` });
    }
    if (cmd === 'تغيير-اسم') {
      const user = interaction.options.getUser('العضو');
      const nick = interaction.options.getString('الاسم');
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member) return interaction.reply({ content: '❌ العضو غير موجود.', flags: MessageFlags.Ephemeral });
      await member.setNickname(nick);
      return interaction.reply({ content: `✏️ تم تغيير اسم ${user.tag} إلى **${nick}**.` });
    }
    if (cmd === 'اعطاء-رتبة') {
      const user = interaction.options.getUser('العضو');
      const role = interaction.options.getRole('الرتبة');
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member) return interaction.reply({ content: '❌ العضو غير موجود.', flags: MessageFlags.Ephemeral });
      await member.roles.add(role.id);
      return interaction.reply({ content: `✅ تم إعطاء رتبة ${role} لـ ${user.tag}.` });
    }
    if (cmd === 'سحب-رتبة') {
      const user = interaction.options.getUser('العضو');
      const role = interaction.options.getRole('الرتبة');
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member) return interaction.reply({ content: '❌ العضو غير موجود.', flags: MessageFlags.Ephemeral });
      await member.roles.remove(role.id);
      return interaction.reply({ content: `🗑️ تم سحب رتبة ${role} من ${user.tag}.` });
    }
    if (cmd === 'سحب-عضو') {
      const user = interaction.options.getUser('العضو');
      const ch = interaction.options.getChannel('الروم');
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member) return interaction.reply({ content: '❌ العضو غير موجود.', flags: MessageFlags.Ephemeral });
      await member.voice.setChannel(ch.id);
      return interaction.reply({ content: `🔊 تم نقل ${user.tag} إلى ${ch}.` });
    }
    if (cmd === 'معلومات-عضو') {
      const user = interaction.options.getUser('العضو');
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      const embed = new EmbedBuilder()
        .setTitle(`معلومات ${user.tag}`)
        .setThumbnail(user.displayAvatarURL())
        .addFields(
          { name: 'الآيدي', value: user.id, inline: true },
          { name: 'تاريخ الانضمام', value: member?.joinedAt ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : 'غير متوفر', inline: true }
        );
      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }
    if (cmd === 'معلومات-السيرفر') {
      const g = interaction.guild;
      const embed = new EmbedBuilder()
        .setTitle(g.name)
        .setThumbnail(g.iconURL() || null)
        .addFields(
          { name: 'الأعضاء', value: String(g.memberCount), inline: true },
          { name: 'الرومات', value: String(g.channels.cache.size), inline: true },
          { name: 'الرتب', value: String(g.roles.cache.size), inline: true }
        );
      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }
    if (cmd === 'تصفير-روم') {
      const oldCh = interaction.channel;
      const newCh = await oldCh.clone({ reason: `Nuke by ${interaction.user.tag}` });
      await oldCh.delete().catch(() => null);
      await newCh.send(`💥 تم تصفير الروم بواسطة <@${interaction.user.id}>.`);
      return;
    }
    if (cmd === 'ارسال') {
      const msg = interaction.options.getString('الرسالة');
      const ch = interaction.options.getChannel('الروم') || interaction.channel;
      await ch.send(msg);
      return interaction.reply({ content: '✅ تم إرسال الرسالة.', flags: MessageFlags.Ephemeral });
    }

    if (cmd === 'خاص') {
      const text = interaction.options.getString('الرسالة');
      const targetUser = interaction.options.getUser('العضو');
      const targetRole = interaction.options.getRole('الرتبة');
      const title = interaction.options.getString('العنوان')?.trim() || '';
      const image = interaction.options.getString('الصورة')?.trim() || '';
      const color = parseHexColor(interaction.options.getString('اللون'), 0x2b2d31);

      if (!targetUser && !targetRole) {
        return interaction.reply({ content: '❌ اختر **العضو** أو **الرتبة** على الأقل.', flags: MessageFlags.Ephemeral });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const recipients = new Map();
      if (targetUser) recipients.set(targetUser.id, targetUser);
      if (targetRole) {
        await interaction.guild.members.fetch().catch(() => null);
        const roleMembers = interaction.guild.members.cache.filter(m => !m.user.bot && m.roles.cache.has(targetRole.id));
        for (const [, m] of roleMembers) {
          recipients.set(m.id, m.user);
        }
      }

      const payload = (title || image || interaction.options.getString('اللون'))
        ? {
            embeds: [
              new EmbedBuilder()
                .setTitle(title || `رسالة من ${interaction.guild.name}`)
                .setDescription(text)
                .setColor(color)
                .setImage(image || null)
                .setFooter({ text: `من سيرفر: ${interaction.guild.name}` })
            ]
          }
        : { content: text };

      let sent = 0;
      let failed = 0;
      for (const [, userObj] of recipients) {
        const ok = await userObj.send(payload).then(() => true).catch(() => false);
        if (ok) sent++;
        else failed++;
        if (recipients.size > 5) {
          await new Promise(r => setTimeout(r, 350));
        }
      }

      return interaction.editReply({
        content: `✉️ اكتمل الإرسال بالخاص:
• نجح: **${sent}**
• فشل (الخاص مقفل أو البوت لا يشارك السيرفر): **${failed}**`
      });
    }

    // --- نظام عرض المنتجات (10 أوامر) ---
    if (cmd === 'عرض-منتج') {
      const products = loadJson(PRODUCTS_FILE, {});
      const id = `${String(Date.now()).slice(-5)}${Math.floor(Math.random() * 90 + 10)}`;
      const targetCh = interaction.options.getChannel('الروم') || interaction.channel;
      const productItemVal = interaction.options.getString('المنتج')?.trim() || '';
      const product = {
        id,
        guildId: interaction.guild.id,
        channelId: targetCh.id,
        sellerId: interaction.user.id,
        sellerTag: interaction.user.tag,
        title: interaction.options.getString('العنوان'),
        price: interaction.options.getString('السعر'),
        productItem: productItemVal,
        image: interaction.options.getString('الصورة')?.trim() || '',
        color: parseHexColor(interaction.options.getString('اللون'), 0x2b2d31),
        description: interaction.options.getString('التفاصيل')?.trim() || '',
        quantity: interaction.options.getString('الكمية')?.trim() || '',
        warranty: interaction.options.getString('الضمان')?.trim() || '',
        payment: interaction.options.getString('طرق-الدفع')?.trim() || ''
      };
      const msg = await targetCh.send({ embeds: [buildProductEmbed(product)] });
      product.messageId = msg.id;
      products[id] = product;
      saveJson(PRODUCTS_FILE, products);
      return interaction.reply({ content: `✅ تم نشر المنتج في ${targetCh} — رقم المنتج: \`${id}\``, flags: MessageFlags.Ephemeral });
    }

    if (cmd === 'عرض-منتجات') {
      const raw = interaction.options.getString('المنتجات') || '';
      const parts = raw.split(/[|\n]/).map(s => s.trim()).filter(Boolean).slice(0, 15);
      if (!parts.length) return interaction.reply({ content: '❌ أدخل منتجاً واحداً على الأقل.', flags: MessageFlags.Ephemeral });
      const targetCh = interaction.options.getChannel('الروم') || interaction.channel;
      const color = parseHexColor(interaction.options.getString('اللون'), 0x2b2d31);
      const warranty = interaction.options.getString('الضمان')?.trim() || '';
      const payment = interaction.options.getString('طرق-الدفع')?.trim() || '';
      const products = loadJson(PRODUCTS_FILE, {});
      const createdIds = [];

      for (let i = 0; i < parts.length; i++) {
        const seg = parts[i];
        const [left, right] = seg.split(':').map(s => s?.trim() || '');
        const title = left || `منتج ${i + 1}`;
        const price = right || 'غير محدد';
        const id = `${String(Date.now()).slice(-5)}${String(i).padStart(2, '0')}`;
        const product = {
          id,
          guildId: interaction.guild.id,
          channelId: targetCh.id,
          sellerId: interaction.user.id,
          sellerTag: interaction.user.tag,
          title,
          price,
          productItem: title,
          image: '',
          color,
          description: '',
          quantity: '',
          warranty,
          payment
        };
        const msg = await targetCh.send({ embeds: [buildProductEmbed(product)] });
        product.messageId = msg.id;
        products[id] = product;
        createdIds.push(id);
      }
      saveJson(PRODUCTS_FILE, products);
      return interaction.reply({ content: `✅ تم نشر **${createdIds.length}** منتجات في ${targetCh} — الأرقام: ${createdIds.map(x => `\`${x}\``).join(', ')}`, flags: MessageFlags.Ephemeral });
    }

    if (cmd === 'تعديل-منتج') {
      const id = interaction.options.getString('رقم_المنتج').trim();
      const products = loadJson(PRODUCTS_FILE, {});
      const product = products[id];
      if (!product) return interaction.reply({ content: '❌ المنتج غير موجود.', flags: MessageFlags.Ephemeral });
      if (product.sellerId !== interaction.user.id && !interaction.memberPermissions.has(PermissionFlagsBits.ManageMessages)) {
        return interaction.reply({ content: '❌ لا تملك صلاحية تعديل هذا المنتج.', flags: MessageFlags.Ephemeral });
      }
      const title = interaction.options.getString('العنوان');
      const price = interaction.options.getString('السعر');
      const productItem = interaction.options.getString('المنتج');
      const image = interaction.options.getString('الصورة');
      const color = interaction.options.getString('اللون');
      const description = interaction.options.getString('التفاصيل');
      const quantity = interaction.options.getString('الكمية');
      const warranty = interaction.options.getString('الضمان');
      const payment = interaction.options.getString('طرق-الدفع');
      if (title !== null) product.title = title;
      if (price !== null) product.price = price;
      if (productItem !== null) {
        product.productItem = productItem.trim();
        delete product.nitro;
      }
      if (image !== null) product.image = image.trim();
      if (color !== null) product.color = parseHexColor(color, product.color);
      if (description !== null) product.description = description.trim();
      if (quantity !== null) product.quantity = quantity.trim();
      if (warranty !== null) product.warranty = warranty.trim();
      if (payment !== null) product.payment = payment.trim();

      const ch = await interaction.guild.channels.fetch(product.channelId).catch(() => null);
      const msg = ch ? await ch.messages.fetch(product.messageId).catch(() => null) : null;
      if (msg) await msg.edit({ embeds: [buildProductEmbed(product)] }).catch(() => null);
      products[id] = product;
      saveJson(PRODUCTS_FILE, products);
      return interaction.reply({ content: `✅ تم تعديل المنتج \`${id}\`.`, flags: MessageFlags.Ephemeral });
    }

    if (cmd === 'تعديل-لون-منتج') {
      const id = interaction.options.getString('رقم_المنتج').trim();
      const products = loadJson(PRODUCTS_FILE, {});
      const product = products[id];
      if (!product) return interaction.reply({ content: '❌ المنتج غير موجود.', flags: MessageFlags.Ephemeral });
      product.color = parseHexColor(interaction.options.getString('اللون'), product.color || 0x2b2d31);
      const ch = await interaction.guild.channels.fetch(product.channelId).catch(() => null);
      const msg = ch ? await ch.messages.fetch(product.messageId).catch(() => null) : null;
      if (msg) await msg.edit({ embeds: [buildProductEmbed(product)] }).catch(() => null);
      products[id] = product;
      saveJson(PRODUCTS_FILE, products);
      return interaction.reply({ content: `🎨 تم تغيير لون المنتج \`${id}\`.`, flags: MessageFlags.Ephemeral });
    }

    if (cmd === 'تعديل-كمية-منتج') {
      const id = interaction.options.getString('رقم_المنتج').trim();
      const products = loadJson(PRODUCTS_FILE, {});
      const product = products[id];
      if (!product) return interaction.reply({ content: '❌ المنتج غير موجود.', flags: MessageFlags.Ephemeral });
      product.quantity = interaction.options.getString('الكمية').trim();
      const ch = await interaction.guild.channels.fetch(product.channelId).catch(() => null);
      const msg = ch ? await ch.messages.fetch(product.messageId).catch(() => null) : null;
      if (msg) await msg.edit({ embeds: [buildProductEmbed(product)] }).catch(() => null);
      products[id] = product;
      saveJson(PRODUCTS_FILE, products);
      return interaction.reply({ content: `📦 تم تحديث كمية المنتج \`${id}\` إلى **${product.quantity}**.`, flags: MessageFlags.Ephemeral });
    }

    if (cmd === 'حذف-منتج') {
      const id = interaction.options.getString('رقم_المنتج').trim();
      const products = loadJson(PRODUCTS_FILE, {});
      const product = products[id];
      if (!product) return interaction.reply({ content: '❌ المنتج غير موجود.', flags: MessageFlags.Ephemeral });
      const ch = await interaction.guild.channels.fetch(product.channelId).catch(() => null);
      const msg = ch ? await ch.messages.fetch(product.messageId).catch(() => null) : null;
      if (msg) await msg.delete().catch(() => null);
      delete products[id];
      saveJson(PRODUCTS_FILE, products);
      return interaction.reply({ content: `🗑️ تم حذف المنتج \`${id}\`.`, flags: MessageFlags.Ephemeral });
    }

    if (cmd === 'قائمة-المنتجات') {
      const products = loadJson(PRODUCTS_FILE, {});
      const list = Object.values(products).filter(p => p.guildId === interaction.guild.id);
      if (!list.length) return interaction.reply({ content: '📭 لا توجد منتجات محفوظة في هذا السيرفر.', flags: MessageFlags.Ephemeral });
      const lines = list.slice(0, 25).map(p => `• \`${p.id}\` — **${p.title}** | 💰 ${p.price || '-'} | 📦 ${p.quantity || '-'}`);
      return interaction.reply({ content: `🛍️ **المنتجات المحفوظة (${list.length}):**
${lines.join('\n')}`, flags: MessageFlags.Ephemeral });
    }

    if (cmd === 'بحث-منتج') {
      const q = interaction.options.getString('كلمة').trim().toLowerCase();
      const products = loadJson(PRODUCTS_FILE, {});
      const matches = Object.values(products).filter(p =>
        p.guildId === interaction.guild.id &&
        (String(p.id).toLowerCase().includes(q) || String(p.title || '').toLowerCase().includes(q) || String(p.productItem || '').toLowerCase().includes(q))
      );
      if (!matches.length) return interaction.reply({ content: '🔎 لم يتم العثور على منتجات مطابقة.', flags: MessageFlags.Ephemeral });
      const lines = matches.slice(0, 15).map(p => `• \`${p.id}\` — **${p.title}** (${p.price || '-'})`);
      return interaction.reply({ content: `🔎 **نتائج البحث:**
${lines.join('\n')}`, flags: MessageFlags.Ephemeral });
    }

    if (cmd === 'نقل-منتج') {
      const id = interaction.options.getString('رقم_المنتج').trim();
      const targetCh = interaction.options.getChannel('الروم');
      const products = loadJson(PRODUCTS_FILE, {});
      const product = products[id];
      if (!product) return interaction.reply({ content: '❌ المنتج غير موجود.', flags: MessageFlags.Ephemeral });
      const oldCh = await interaction.guild.channels.fetch(product.channelId).catch(() => null);
      const oldMsg = oldCh ? await oldCh.messages.fetch(product.messageId).catch(() => null) : null;
      if (oldMsg) await oldMsg.delete().catch(() => null);
      const newMsg = await targetCh.send({ embeds: [buildProductEmbed(product)] });
      product.channelId = targetCh.id;
      product.messageId = newMsg.id;
      products[id] = product;
      saveJson(PRODUCTS_FILE, products);
      return interaction.reply({ content: `🚚 تم نقل المنتج \`${id}\` إلى ${targetCh}.`, flags: MessageFlags.Ephemeral });
    }

    if (cmd === 'تكرار-منتج') {
      const id = interaction.options.getString('رقم_المنتج').trim();
      const products = loadJson(PRODUCTS_FILE, {});
      const srcProd = products[id];
      if (!srcProd) return interaction.reply({ content: '❌ المنتج الأصلي غير موجود.', flags: MessageFlags.Ephemeral });
      const targetCh = interaction.options.getChannel('الروم') || interaction.channel;
      const newId = `${String(Date.now()).slice(-5)}${Math.floor(Math.random() * 90 + 10)}`;
      const copyProd = {
        ...srcProd,
        id: newId,
        channelId: targetCh.id,
        sellerId: interaction.user.id,
        sellerTag: interaction.user.tag,
        price: interaction.options.getString('السعر') || srcProd.price
      };
      const msg = await targetCh.send({ embeds: [buildProductEmbed(copyProd)] });
      copyProd.messageId = msg.id;
      products[newId] = copyProd;
      saveJson(PRODUCTS_FILE, products);
      return interaction.reply({ content: `📄 تم تكرار المنتج في ${targetCh} — الرقم الجديد: \`${newId}\``, flags: MessageFlags.Ephemeral });
    }
  } catch (err) {
    console.error('[Handler Error]', err);
    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: `❌ حدث خطأ أثناء تنفيذ الأمر: ${err.message}`, flags: MessageFlags.Ephemeral }).catch(() => null);
    }
  }
});

if (TOKEN && TOKEN !== 'PUT_YOUR_NEW_TOKEN_HERE_AFTER_RESET') {
  client.login(TOKEN).catch((e) => console.error('[Login Error]', e.message));
}

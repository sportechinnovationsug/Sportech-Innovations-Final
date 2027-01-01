/**
 * The pictures of the course notes. In a note, a line of its own shows one: ![Words under the picture](motherboard)
 * The files are in public/note-pictures. The size is here so that the pages of a PDF can be counted before a picture is loaded.
 * Photos are only from Wikimedia Commons and only public domain or CC0. All drawings are our own.
 */
export interface NotePicture {
  file: string;
  width: number;
  height: number;
  /** What the picture shows, for people who do not see it. */
  alt: string;
  /** The names of the numbers in the picture. */
  parts?: string[];
  /** Where a photo comes from. */
  source?: { file: string; by: string; licence: string };
}

export const NOTE_PICTURES: Record<string, NotePicture> = {
  "motherboard": {
    file: 'motherboard.jpg', width: 1080, height: 783,
    alt: "A motherboard seen from above, with numbers on ten parts.",
    parts: ["CPU cooler; the CPU and its socket are under it", "RAM slots", "PCIe x16 slot", "PCIe x1 slot", "PCI slots (older)", "SATA connectors", "24-pin main power connector", "CMOS battery", "Heat sink of the chipset", "Rear ports"],
    source: { file: "PCWare IPM41-D3 Motherboard (53163017113).jpg", by: "Davidson F", licence: "CC0" },
  },
  "inside-a-case": {
    file: 'inside-a-case.jpg', width: 1080, height: 837,
    alt: "The inside of an open desktop computer, with numbers on nine parts.",
    parts: ["Power supply", "Main power cable, in the motherboard", "CMOS battery", "Heat sink of the chipset", "Cover that leads air to the CPU cooler", "Bay with the optical drive", "Holder for the adapter cards", "SATA data cables", "Hard disk in its bay"],
    source: { file: "Computer motherboard 6.jpg", by: "Kurt Kaiser", licence: "CC0" },
  },
  "cpu-in-socket": {
    file: 'cpu-in-socket.jpg', width: 1080, height: 718,
    alt: "A CPU in its socket on a motherboard, held by a metal frame with a lever.",
    parts: ["CPU", "Metal frame that holds the CPU", "Lever of the socket, closed", "Coils and capacitors that feed the CPU"],
    source: { file: "Dell Optiplex 9020 Mobo (2).jpg", by: "Oligopolism", licence: "CC0" },
  },
  "dimm-and-sodimm": {
    file: 'dimm-and-sodimm.jpg', width: 1080, height: 502,
    alt: "A long RAM module for a desktop above a RAM module for a laptop, which is about half as long.",
    parts: ["DIMM, for a desktop", "SODIMM, for a laptop"],
    source: { file: "DDR2 DIMM SODIMM Comparison.jpg", by: "SaltyCruton", licence: "CC0" },
  },
  "hard-disk-inside": {
    file: 'hard-disk-inside.jpg', width: 1080, height: 942,
    alt: "An open hard disk with a shiny round disk and an arm above it.",
    parts: ["Magnetic disk, which spins", "Motor", "Head, which reads and writes", "Arm, which moves the head"],
    source: { file: "Open hard-drive.jpg", by: "Zzubnik", licence: "Public domain" },
  },
  "hard-disk-and-m2": {
    file: 'hard-disk-and-m2.jpg', width: 1080, height: 1026,
    alt: "A hard disk beside two M.2 SSDs, which are much smaller.",
    parts: ["3.5-inch hard disk", "Long M.2 SSD", "Short M.2 SSD"],
    source: { file: "SEAGATE 7200.9 160GB HDD+2230 256GB NVME SSD+SANDISK X400 256GB SSD.jpg", by: "User5515", licence: "CC0" },
  },
  "power-connectors": {
    file: 'power-connectors.jpg', width: 1080, height: 601,
    alt: "Two white power connectors with coloured wires: a wide one and a square one.",
    parts: ["Main connector for the motherboard. This older one has 20 pins; new ones have 24", "4-pin CPU connector"],
    source: { file: "ATX PS ATX connector.jpg", by: "Baran Ivo", licence: "Public domain" },
  },
  "wrist-strap": {
    file: 'wrist-strap.jpg', width: 1080, height: 812,
    alt: "An antistatic wrist strap with a metal plate, a long cord and a clip.",
    parts: ["Metal plate, which must touch your skin", "Cord", "Clip for the mat or for bare metal"],
    source: { file: "Antistatic wrist strap 2.JPG", by: "MKFI", licence: "Public domain" },
  },
  "swollen-capacitors": {
    file: 'swollen-capacitors.jpg', width: 1080, height: 920,
    alt: "Capacitors on a motherboard. One has burst and others have leaked.",
    parts: ["Burst: its metal can is gone", "Leaked: brown marks on the top", "The silver top must be flat and clean"],
    source: { file: "Vp6 blown capacitor.jpg", by: "Ethanbrodsky", licence: "Public domain" },
  },
  "multimeter": {
    file: 'multimeter.jpg', width: 1080, height: 718,
    alt: "A digital multimeter with a red and a black lead.",
    parts: ["Display", "Dial, to choose what you measure", "Black lead, in COM", "Red lead, in the socket marked V", "The tips that touch the battery"],
    source: { file: "Aneng AN870 multimeter 01.jpg", by: "Retired electrician", licence: "CC0" },
  },
  "graphics-card": {
    file: 'graphics-card.jpg', width: 1080, height: 783,
    alt: "A graphics card with a fan, two ports and a row of gold contacts.",
    parts: ["Fan", "Heat sink", "Ports for the monitor", "Bracket, fixed to the case with a screw", "Gold contacts, which go into the PCIe slot"],
    source: { file: "MSI GeForce GT 1030 2G LP OC Graphics Card 20200604-001.jpg", by: "Gary Houston", licence: "CC0" },
  },
  "laptop-inside": {
    file: 'laptop-inside.jpg', width: 1080, height: 775,
    alt: "The inside of an open laptop, with numbers on eight parts.",
    parts: ["RAM (SODIMM)", "Bay for the 2.5-inch drive", "Fan", "Heat pipe over the CPU", "Wireless card with two antenna wires", "CMOS battery", "Speaker", "Hinge"],
    source: { file: "Samsung nc20 open.jpg", by: "Nogo", licence: "Public domain" },
  },
  "fire-pass": { file: 'fire-pass.png', width: 1080, height: 978, alt: "Four drawings. 1 Pull the pin. 2 Aim at the base of the fire. 3 Squeeze the handle. 4 Sweep from side to side." },
  "case-airflow": { file: 'case-airflow.png', width: 1080, height: 810, alt: "A computer case from the side. Two fans at the front bring cool air in. Fans at the back and the top push hot air out." },
  "computer-ports": { file: 'computer-ports.png', width: 1080, height: 900, alt: "The shapes of nine ports: USB-A, USB-C, HDMI, DisplayPort, VGA, DVI, RJ-45, 3.5 mm audio and PS/2." },
  "antistatic-place": { file: 'antistatic-place.png', width: 1080, height: 930, alt: "A hand with a wrist strap. Its cord is clipped to an antistatic mat, and the mat is clipped to the metal of the computer on it." },
  "start-of-a-computer": { file: 'start-of-a-computer.png', width: 1080, height: 1200, alt: "Five steps from top to bottom: power button, firmware starts, POST, boot order, operating system. If POST fails there are beeps, a light or a message." },
  "raid-levels": { file: 'raid-levels.png', width: 1080, height: 1296, alt: "How four RAID levels place the data. RAID 0 splits it over two drives. RAID 1 keeps the same data on two drives. RAID 5 uses three drives with parity. RAID 10 uses two mirrored pairs." },
  "paste-and-screws": { file: 'paste-and-screws.png', width: 1080, height: 606, alt: "Left: thermal paste as large as a grain of rice in the centre of the CPU. Right: the four screws of the cooler, tightened in a cross: top left, bottom right, top right, bottom left." },
  "six-steps": { file: 'six-steps.png', width: 1080, height: 1110, alt: "The six steps: identify, list probable causes, test one cause, plan and solve, verify and prevent, document. When the cause was wrong, an arrow goes from step 3 back to step 2." },
  "space-for-two-systems": { file: 'space-for-two-systems.png', width: 1080, height: 816, alt: "Three bars. First C: fills the whole drive. After Shrink Volume there is unallocated space beside C:. Ubuntu is then installed in that space." },
  "hypervisor-types": { file: 'hypervisor-types.png', width: 1080, height: 762, alt: "Type 1: the virtual machines stand on the hypervisor, and that stands on the hardware. Type 2: there is Windows or Linux between the hypervisor and the hardware." },
  "backup-3-2-1": { file: 'backup-3-2-1.png', width: 1080, height: 720, alt: "Copy 1 is on your computer, copy 2 on an external drive and copy 3 in another place or online." },
  "backup-types": { file: 'backup-types.png', width: 1080, height: 1008, alt: "Two charts after a full backup on Sunday. Incremental: 2 GB on each day. Differential: 2 GB on Monday, 4 GB on Tuesday and 6 GB on Wednesday." },
  "screen-layers": { file: 'screen-layers.png', width: 1080, height: 618, alt: "An LED screen has glass, liquid crystals and an LED backlight. An OLED screen has glass and pixels that make light, without a backlight." },
  "touch-screen-layers": { file: 'touch-screen-layers.png', width: 1080, height: 654, alt: "A phone and the three layers of its screen: glass, digitiser and display." },
  "front-panel-pins": { file: 'front-panel-pins.png', width: 1080, height: 756, alt: "The pins for the front panel. Top row: PWR LED plus and minus, then the two pins of PWR SW. Bottom row: HDD LED plus and minus, then the two pins of RESET SW." },
  "m2-drive": { file: 'm2-drive.png', width: 1080, height: 768, alt: "Two drawings. 1 The M.2 SSD goes into its slot at a slight angle. 2 It lies flat, held by a small screw." },
  "stand-offs": { file: 'stand-offs.png', width: 1080, height: 492, alt: "A motherboard from the side. Stand-offs hold it above the metal case, with an air gap between them." },
  "fragmentation": { file: 'fragmentation.png', width: 1080, height: 564, alt: "Top: the pieces of file A are spread over the drive. Bottom: after defragmenting, all pieces of file A stand together." },
  "thin-clients": { file: 'thin-clients.png', width: 1080, height: 792, alt: "One server joined to four thin clients, each with a screen and a keyboard." },
  "path-of-a-file": { file: 'path-of-a-file.png', width: 1080, height: 750, alt: "Folders inside one another: C:, Users, Amina, Documents, and in it the file notes.docx." },
  "charger-check": { file: 'charger-check.png', width: 1080, height: 630, alt: "A laptop that needs 19 V and 3.42 A, with a charger that gives 19 V and 4.74 A. The voltage is the same, the current is higher, and the plug is the same." },
  "power-problems": { file: 'power-problems.png', width: 1080, height: 936, alt: "Waves of the mains power. Normal is even. Sag and brownout are lower, surge is higher, a spike is one sudden high point, and in a blackout the line is flat." },
};

export const notePicture = (name: string): NotePicture | undefined => (Object.hasOwn(NOTE_PICTURES, name) ? NOTE_PICTURES[name] : undefined);
export const pictureUrl = (p: NotePicture): string => `/note-pictures/${p.file}`;

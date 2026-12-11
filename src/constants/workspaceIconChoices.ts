/**
 * Workspace icon catalog.
 *
 * This is the one catalog used by the tab-icon picker. Tabs save an icon's URL,
 * so category paths and numbered files stay stable when artwork is updated.
 * Legacy workspace-icons URLs are translated at render time. Collection IDs correspond to the visible category buttons
 * in WorkspaceIconPicker.tsx. Emoji sheet numbers refer to cells in the uploaded
 * source sheets; named additions use a descriptive label for screen readers.
 * New images use transparent 160 × 160 WebP canvases; their visible artwork is
 * centered and scaled to a maximum side of 136px for consistent display size.
 */
import {
  pinkPixelIllustrationNumbers,
  workspaceIconAssetPath,
} from "./workspaceIconPaths";
import { workspaceIconManifest } from "../generated/workspaceIconManifest";

export type WorkspaceIconCollectionId =
  | "pink-iphone"
  | "retro-pixel"
  | "folder-art"
  | "emoji-expressions"
  | "emoji-people"
  | "emoji-nature"
  | "emoji-food-travel"
  | "emoji-objects"
  | "outline-icons"
  | "glassday-icons";

export type WorkspaceIconChoice = {
  id: string;
  src: string;
  label: string;
};

/* Keep the original numeric paths stable for tabs that already saved an icon.
   Duplicate or incomplete art is hidden from new choices without breaking an
   existing tab that still points to its original image URL. */
const repairedDuplicateSlots: Partial<Record<WorkspaceIconCollectionId, ReadonlySet<number>>> = {
  // These saved URLs now show a complete neighboring drawing. Keep them out of
  // the picker where the replacement would otherwise duplicate a good icon.
  "pink-iphone": new Set([92, 99, 102, 139, 177, 179, 288, 345, 348, 355, 357, 398, 405]),
  "retro-pixel": new Set([61, 62, 63, 69, 71, 109, 137, 139]),
};

/**
 * These remaining source crops contain only meaningless detached shapes. Their
 * files contain transparent placeholders so old saved icon URLs never display
 * a chopped fragment; they are hidden from the picker as well.
 */
const unusablePinkIllustrationSlots = new Set([
  216, 217, 218, // detached pink bars/squares with crop artifacts
  407, 408, 409, // isolated pill/bar fragments with stray crop pixels
  539, // a single leftover sliver rather than a complete illustration
]);

const numberedIcons = (
  collection: Exclude<WorkspaceIconCollectionId, "folder-art" | `emoji-${string}`>,
  lastStableNumber: number,
  label: string
): WorkspaceIconChoice[] =>
  Array.from({ length: lastStableNumber }, (_, index) => index + 1)
    .filter((number) => !repairedDuplicateSlots[collection]?.has(number))
    .map((number) => {
      const paddedNumber = String(number).padStart(3, "0");
      return {
        id: `${collection}-${paddedNumber}`,
        src: workspaceIconAssetPath(collection, `${paddedNumber}.webp`),
        label: `${label} ${number}`,
      };
    });

/**
 * Named Drive additions are kept beside their file path instead of hiding the
 * meaning behind a generated number. To add another icon, add its matching
 * label here and place its 160px transparent WebP in the same numbered slot.
 */
const namedIcons = (
  collection: WorkspaceIconCollectionId,
  entries: Array<{ number: number; label: string }>
): WorkspaceIconChoice[] =>
  entries.map(({ number, label }) => {
    const paddedNumber = String(number).padStart(3, "0");
    return {
      id: `${collection}-${paddedNumber}`,
      src: workspaceIconAssetPath(collection, `${paddedNumber}.webp`),
      label,
    };
  });

const pinkStickerAdditions = namedIcons("pink-iphone", [
  { number: 599, label: "Blue earth heart" },
  { number: 600, label: "Sparkling pink star" },
  { number: 601, label: "Ribbon cat" },
  { number: 602, label: "Devil cat with hearts" },
  { number: 603, label: "Sparkly toy ray gun" },
  { number: 604, label: "Flower cat" },
  { number: 605, label: "Heart hands" },
  { number: 606, label: "Speech bubble" },
  { number: 607, label: "Heart cloud" },
  { number: 608, label: "Face holding a heart" },
  { number: 609, label: "Flower cloud" },
  { number: 610, label: "Angry cloud" },
  { number: 611, label: "Devil face with crown" },
  { number: 612, label: "Piano keys" },
  // 최근 Drive 추가분 중 핑크 일러스트 분류와 어울리는 단독 하트 아이콘.
  { number: 613, label: "Candy pink heart" },
]);

/**
 * The five original line-drawn navigation glyphs are available alongside the
 * sticker art. Their stable values are rendered as Lucide SVGs, so they stay
 * crisp at every picker and tab size without adding image files.
 */
const outlineIconChoices: WorkspaceIconChoice[] = [
  { id: "outline-home", src: "outline:home", label: "Home outline icon" },
  { id: "outline-career", src: "outline:career", label: "Career outline icon" },
  { id: "outline-study", src: "outline:study", label: "Study outline icon" },
  { id: "outline-memo", src: "outline:memo", label: "Memo outline icon" },
  { id: "outline-life", src: "outline:life", label: "Life outline icon" },
];

/**
 * The three matching Glassday icon sheets are sliced into individual
 * transparent WebP files in public/workspace-icons/glassday/. Labels follow
 * the Drive sheets in order, then each sheet left-to-right and top-to-bottom.
 */
const glassdayIconLabels = [
  "Home", "Calendar", "Check mark", "Bell", "Settings",
  "Folder", "Search", "Cloud upload", "Cloud download", "Star",
  "Bookmark", "Heart", "Sparkle", "Star sparkle", "Link",
  "Mail", "Speech bubble", "Clock", "Refresh", "Sliders",
  "Lock", "Key", "Pie chart", "Bar chart", "Checklist",
  "Opal heart", "Sparkle", "Crescent moon", "Cloud", "Saturn",
  "Ribbon", "Heart letter", "Heart calendar", "Checklist", "Bell",
  "Folder", "Search", "Play", "Pause", "Refresh",
  "Wi-Fi", "Location", "Home", "Settings", "Lock",
  "Sliders", "Battery", "Bar chart", "Speech bubble", "Four-leaf clover",
  "Home", "Calendar", "Folder", "Star", "Bell",
  "Search", "Settings", "Heart", "Play", "Pause",
  "Mail", "Speech bubble", "Cloud", "Crescent moon", "Sun",
  "Bookmark", "Check mark", "Switch", "Battery", "Wi-Fi",
  "Download", "Upload", "Refresh", "Add", "Close",
];

const glassdayIconChoices = namedIcons(
  "glassday-icons",
  glassdayIconLabels.map((label, index) => ({ number: index + 1, label }))
);

/*
 * Icons from the latest Drive upload are cut from their original 5 × 5 sheets
 * one cell at a time. Their filenames keep the catalog IDs stable; the labels
 * describe the artwork so a person choosing icons does not need to know which
 * sheet or cell it came from. Blank cells and close repeats were left out.
 *
 * The source sheets have different amounts of transparent padding, so their
 * original crop sizes would make some pictures look tiny beside others. Each
 * generated WebP was trimmed to its visible pixels and scaled so its
 * longest visible side is exactly 136 px on a transparent 160 px canvas. This
 * also gives every heart the same visible-size target as the existing pink
 * heart icons while preserving each heart's original shape and proportions.
 */
const pinkDriveAdditions = namedIcons("pink-iphone", [
  { number: 614, label: "Shooting star" },
  { number: 615, label: "Purple crescent moon" },
  { number: 616, label: "Full moon" },
  { number: 617, label: "Saturn" },
  { number: 618, label: "Deep pink rose" },
  { number: 619, label: "Navy rose" },
  { number: 620, label: "Black rose" },
  { number: 621, label: "Wine flower" },
  { number: 622, label: "Navy flower" },
  { number: 623, label: "Red flower" },
  { number: 624, label: "Small flower sprig" },
  { number: 625, label: "Blue hydrangea" },
  { number: 626, label: "Cherry" },
  { number: 627, label: "Strawberry" },
  { number: 628, label: "Raspberry" },
  { number: 629, label: "Blackberry" },
  { number: 630, label: "Blueberry" },
  { number: 631, label: "Pomegranate" },
  { number: 632, label: "Macaron" },
  { number: 633, label: "Cherry cupcake" },
  { number: 634, label: "Slice of cake" },
  { number: 635, label: "Red wine" },
  { number: 636, label: "Iced coffee" },
  { number: 637, label: "Perfume bottle" },
  { number: 638, label: "Glass candle" },
  { number: 639, label: "Rainbow glass heart" },
  { number: 640, label: "Pink glass heart" },
  { number: 641, label: "Purple glass heart" },
  { number: 642, label: "Blue glass heart" },
  { number: 643, label: "Mint glass heart" },
  { number: 644, label: "Gold glass heart" },
  { number: 645, label: "Sparkling pink heart" },
  { number: 646, label: "Dark navy heart" },
  { number: 647, label: "Opal ribbon" },
  { number: 648, label: "Pink ribbon" },
  { number: 649, label: "Purple ribbon" },
  { number: 650, label: "Blue ribbon" },
  { number: 651, label: "Mint ribbon" },
  { number: 652, label: "Gold ribbon" },
  { number: 653, label: "Pearly pink ribbon" },
  { number: 654, label: "Black ribbon" },
  { number: 655, label: "Opal star sparkle" },
  { number: 656, label: "Pink star sparkle" },
  { number: 657, label: "Purple star sparkle" },
  { number: 658, label: "Blue star sparkle" },
  { number: 659, label: "Mint star sparkle" },
  { number: 660, label: "Pink star" },
  { number: 661, label: "Opal star" },
  { number: 662, label: "Shooting star" },
  { number: 663, label: "Opal planet" },
  { number: 664, label: "Pink tulip" },
  { number: 665, label: "Blue hydrangea" },
  { number: 666, label: "Lily of the valley" },
  { number: 667, label: "Cherry" },
  { number: 668, label: "Pink strawberry" },
  { number: 669, label: "Raspberry" },
  { number: 670, label: "Blueberry" },
  { number: 671, label: "Yellow lemon" },
  { number: 672, label: "Green grapes" },
  { number: 673, label: "Melon" },
  { number: 674, label: "Strawberry cake" },
  { number: 675, label: "Vanilla pudding" },
  { number: 676, label: "Strawberry ice cream" },
  { number: 677, label: "Pink lemonade" },
  { number: 678, label: "Pink teacup" },
  { number: 679, label: "Glass candle" },
  { number: 680, label: "Ribbon gift" },
  { number: 681, label: "Pink compact" },
  { number: 682, label: "Purple headphones" },
  { number: 683, label: "Pink camera" },
  { number: 684, label: "Pink laptop" },
  { number: 685, label: "Gift box with ribbon" },
  { number: 686, label: "Pastel book stack" },
  { number: 687, label: "Pink checklist" },
  { number: 688, label: "Pink heart" },
  { number: 689, label: "Heart with stars" },
  { number: 690, label: "Jewel heart" },
  { number: 691, label: "Heart outline" },
  { number: 692, label: "Heart with ribbon" },
  { number: 693, label: "Heart key" },
  { number: 694, label: "Two hearts" },
  { number: 695, label: "Pink ribbon" },
  { number: 696, label: "Pearly ribbon" },
  { number: 697, label: "Gingham ribbon" },
  { number: 698, label: "Satin ribbon" },
  { number: 699, label: "Pink ribbon bow" },
  { number: 700, label: "Star ornament" },
  { number: 701, label: "Shooting star" },
  { number: 702, label: "Pink sparkle star" },
  { number: 703, label: "Cherry blossom" },
  { number: 704, label: "Rose" },
  { number: 705, label: "Pink tulip" },
  { number: 706, label: "Pink daisy" },
  { number: 707, label: "Peach" },
  { number: 708, label: "Burgundy heart" },
  { number: 709, label: "Purple heart" },
  { number: 710, label: "Violet heart" },
  { number: 711, label: "Navy heart" },
  { number: 712, label: "Black heart" },
  { number: 713, label: "Glossy wine heart" },
  { number: 714, label: "Silver heart" },
  { number: 715, label: "Ruby heart" },
  { number: 716, label: "Heart outline" },
  { number: 717, label: "Overlapping hearts" },
  { number: 718, label: "Burgundy ribbon" },
  { number: 719, label: "Plum ribbon" },
  { number: 720, label: "Navy ribbon" },
  { number: 721, label: "Black ribbon" },
  { number: 722, label: "Sheer rose ribbon" },
  { number: 723, label: "Gray-violet ribbon" },
  { number: 724, label: "Gingham ribbon" },
  { number: 725, label: "Heart padlock" },
  { number: 726, label: "Heart key" },
  { number: 727, label: "Burgundy sparkle" },
  { number: 728, label: "Navy sparkle" },
  { number: 729, label: "Silver sparkle" },
  { number: 730, label: "Burgundy star" },
  { number: 731, label: "Navy star" },
  { number: 732, label: "Silver star" },
  { number: 733, label: "Pink macaron" },
  { number: 734, label: "Cherry cupcake" },
  { number: 735, label: "Strawberry ice cream" },
  { number: 736, label: "Pink teapot" },
  { number: 737, label: "Wine glass" },
  { number: 738, label: "Pink ribbon lipstick" },
  { number: 739, label: "Pink nail polish" },
  { number: 740, label: "Heart mirror" },
  { number: 741, label: "Pink camera" },
  { number: 742, label: "Pink phone" },
  { number: 743, label: "Pink laptop" },
  { number: 744, label: "Pink shopping bag" },
  { number: 745, label: "Calendar with hearts" },
  { number: 746, label: "Pink pen" },
  { number: 747, label: "Pink checklist" },
  { number: 748, label: "Pink binder clip" },
  { number: 749, label: "Pink paper clip" },
  { number: 750, label: "Mint heart" },
  { number: 751, label: "White heart" },
  { number: 752, label: "Jewel heart" },
  { number: 753, label: "Heart outline" },
  { number: 754, label: "Overlapping hearts" },
  { number: 755, label: "Cream ribbon" },
  { number: 756, label: "Blue gingham ribbon" },
  { number: 757, label: "Pink gingham ribbon" },
  { number: 758, label: "Small star sparkle" },
  { number: 759, label: "Gold star" },
  { number: 760, label: "White flower" },
  { number: 761, label: "Purple flower" },
  { number: 762, label: "Blue flower" },
  { number: 763, label: "White lily" },
  { number: 764, label: "Purple crescent" },
  { number: 765, label: "Pink crescent" },
  { number: 766, label: "North star" },
  { number: 767, label: "Snowflake" },
  { number: 768, label: "Bubbles" },
  { number: 769, label: "Pink cherry blossom" },
  { number: 770, label: "Silver lily" },
  { number: 771, label: "Green four-leaf clover" },
  { number: 772, label: "Blue hydrangea" },
  { number: 773, label: "Lily of the valley" },
  { number: 774, label: "Heart peach" },
  { number: 775, label: "Yellow lemon" },
  { number: 776, label: "Pink jelly" },
  { number: 777, label: "Opal diamond" },
]);

/**
 * The illustration sheet was assembled from many source sheets, so its saved
 * numeric order jumps between unrelated objects. Put recognizable families
 * together in the picker. Any icon not listed here keeps its stable source
 * order after these curated groups.
 */
const pinkIllustrationGroups: readonly (readonly number[])[] = [
  // Keep matching silhouettes adjacent before the broader mixed collections.
  // Heart-shaped art and heart stationery can be compared in one continuous run.
  [
    10, 20, 53, 54, 72, 76, 87, 88, 101, 107, 113, 130, 137, 138, 225, 232,
    242, 250, 269, 275, 290, 300, 303, 315, 317, 328, 339, 346, 356, 374, 391,
    392, 401, 425, 452, 479, 487, 492, 515, 522, 527, 535, 554, 572, 588, 592,
    598, 599, 605, 607, 608, 613, 639, 640, 641, 642, 643, 644, 645, 646, 688,
    689, 690, 691, 692, 693, 694, 708, 709, 710, 711, 712, 713, 714, 715, 716,
    717, 725, 726, 750, 751, 752, 753, 754, 774,
  ],
  // All camera illustrations appear together, including Drive additions.
  [59, 155, 318, 415, 516, 594, 683, 741],
  // Book piles stay together rather than being scattered among notes and folders.
  [16, 159, 193, 251, 312, 433, 508, 534, 562, 686],
  // Bows and ribbon variations form one group.
  [
    9, 64, 134, 243, 249, 301, 316, 324, 335, 419, 424, 486, 514, 553, 647,
    648, 649, 650, 651, 652, 653, 654, 680, 685, 695, 696, 697, 698, 699, 718,
    719, 720, 721, 722, 723, 724, 755, 756, 757,
  ],
  // Cat-paw prints are grouped separately from cat faces and full cat poses.
  [7, 68, 86, 345, 423, 485, 531, 550],
  // Cat faces, then full cats in different poses.
  [6, 47, 83, 108, 122, 184, 252, 281, 283, 284, 285, 286, 422, 429, 430, 546, 547],
  [
    40, 41, 44, 45, 63, 65, 71, 78, 84, 93, 183, 186, 187, 189, 190, 255, 257,
    259, 278, 279, 280, 287, 289, 325, 340, 358, 363, 370, 376, 380, 384, 388,
    400, 431, 434, 444, 477, 483, 520, 529, 530, 537, 540, 548, 552, 577,
  ],
  // Memo paper, planners, and writing tools stay together; calendars follow.
  [
    13, 14, 19, 21, 51, 62, 82, 106, 115, 142, 143, 149, 194, 200, 202, 253,
    342, 385, 441, 449, 493, 494, 522, 524, 525, 533, 535, 558, 561, 568, 687,
    746, 747, 748, 749,
  ],
  [85, 201, 254, 310, 394, 492, 563, 745],
  // Clock faces and alarm clocks are adjacent, followed by perfume bottles.
  [12, 74, 150, 214, 256, 311, 389, 432, 491, 538, 566],
  [42, 164, 304, 333, 585, 637],
  // Cameras stay together, followed by computer and phone illustrations.
  [59, 155, 318, 415, 516, 594],
  [2, 98, 111, 114, 129, 197, 198, 248, 360, 368, 371, 372, 381, 387, 489, 528],
  [5, 66, 81, 120, 191, 247, 302, 359, 383, 418, 556],
  // Office supplies, writing tools, notes, books, files, and bags.
  [11, 13, 14, 15, 18, 19, 21, 25, 51, 54, 56, 61, 62, 82, 85, 96, 106, 112, 115, 124, 143, 149, 176, 194, 195, 200, 201, 202, 203, 205, 206, 207, 253, 261, 268, 272, 377, 379, 385, 396, 436, 441, 442, 449, 490, 493, 494, 524, 525, 526, 533, 535, 561, 562, 563, 564, 567, 568],
  [16, 64, 79, 94, 120, 159, 193, 251, 309, 312, 349, 369, 386, 433, 508, 534],
  [17, 28, 49, 80, 89, 95, 116, 117, 165, 208, 220, 267, 296, 303, 365, 367, 380, 435, 447, 503, 512, 514, 571, 574, 576],
  // Pink hearts and heart-shaped gifts.
  [10, 20, 53, 54, 72, 76, 87, 88, 101, 107, 113, 130, 138, 225, 232, 242, 250, 269, 275, 290, 300, 303, 315, 317, 328, 339, 346, 356, 374, 391, 392, 401, 425, 452, 479, 487, 492, 515, 522, 527, 535, 554, 572, 588, 592, 598, 599, 605, 607, 608, 613],
  // Cats and other cuddly characters.
  [6, 26, 40, 41, 44, 45, 47, 63, 65, 71, 78, 83, 84, 93, 95, 97, 99, 103, 108, 117, 118, 122, 166, 167, 169, 177, 179, 181, 182, 183, 184, 185, 186, 187, 189, 190, 252, 255, 257, 259, 278, 279, 280, 281, 283, 284, 285, 286, 287, 325, 340, 343, 350, 354, 355, 357, 358, 363, 367, 370, 373, 376, 380, 384, 388, 389, 400, 422, 429, 430, 431, 434, 444, 477, 483, 520, 529, 530, 537, 540, 546, 547, 548, 552, 577, 601, 602, 604, 608, 610, 611],
  // Flowers, plants, weather, and other nature illustrations.
  [4, 8, 35, 43, 57, 58, 69, 90, 131, 135, 136, 137, 140, 158, 172, 178, 219, 223, 235, 236, 238, 239, 243, 245, 262, 288, 289, 293, 295, 298, 299, 314, 320, 321, 323, 324, 334, 335, 341, 343, 344, 347, 403, 404, 405, 410, 417, 420, 439, 465, 471, 472, 473, 474, 475, 476, 478, 482, 484, 511, 518, 519, 542, 543, 545, 549, 550, 553, 593, 596, 597, 600, 603, 604, 609],
  // Cups, sweets, fruit, and other food or travel items.
  [1, 31, 32, 33, 34, 35, 37, 39, 46, 60, 73, 74, 75, 77, 91, 104, 105, 132, 141, 144, 145, 146, 147, 148, 150, 160, 164, 170, 196, 204, 210, 212, 213, 214, 215, 221, 222, 224, 226, 227, 229, 230, 231, 234, 241, 244, 254, 256, 258, 263, 266, 275, 291, 292, 294, 297, 304, 307, 310, 311, 313, 316, 319, 322, 326, 327, 329, 331, 332, 333, 337, 338, 353, 375, 382, 393, 394, 395, 397, 399, 402, 406, 411, 412, 413, 416, 421, 423, 426, 427, 428, 432, 437, 438, 440, 443, 445, 446, 450, 451, 453, 454, 455, 456, 457, 458, 459, 460, 461, 462, 463, 464, 466, 467, 468, 469, 470, 481, 485, 486, 491, 495, 496, 497, 499, 500, 501, 506, 509, 510, 513, 521, 536, 538, 541, 544, 555, 559, 560, 565, 566, 569, 570, 575, 578, 580, 581, 582, 583, 584, 585, 586, 587, 589, 590, 591, 592, 595, 598],
  // New heart designs stay together for easy side-by-side size comparison.
  [639, 640, 641, 642, 643, 644, 645, 646, 688, 689, 690, 691, 692, 693, 694, 708, 709, 710, 711, 712, 713, 714, 715, 716, 717, 725, 726, 740, 745, 750, 751, 752, 753, 754, 774],
  // Ribbon color and fabric variations stay in one group.
  [647, 648, 649, 650, 651, 652, 653, 654, 680, 685, 695, 696, 697, 698, 699, 718, 719, 720, 721, 722, 723, 724, 738, 755, 756, 757],
  // Moons, stars, planets, snow, and sparkle motifs.
  [614, 615, 616, 617, 655, 656, 657, 658, 659, 660, 661, 662, 663, 700, 701, 702, 730, 731, 732, 758, 759, 764, 765, 767, 768],
  // Flowers and plants grouped independently from food.
  [618, 619, 620, 621, 622, 623, 624, 625, 664, 665, 666, 703, 704, 705, 760, 761, 762, 763, 769, 770, 771, 772, 773],
  // Fruit, drinks, desserts, and candle art.
  [626, 627, 628, 629, 630, 631, 632, 633, 634, 635, 636, 637, 638, 667, 668, 669, 670, 671, 672, 673, 674, 675, 676, 677, 678, 679, 707, 733, 734, 735, 736, 737, 775, 776],
  // Cameras, phones, computers, and headphones.
  [682, 683, 684, 741, 742, 743],
  // Beauty items, stationery, accessories, and household objects.
  [681, 686, 687, 706, 727, 728, 729, 739, 744, 746, 747, 748, 749, 766, 777],
];

const arrangePinkIllustrations = (choices: WorkspaceIconChoice[]): WorkspaceIconChoice[] => {
  const byNumber = new Map(choices.map((choice) => [Number(choice.id.slice(-3)), choice] as const));
  const arranged: WorkspaceIconChoice[] = [];
  const used = new Set<number>();

  for (const group of pinkIllustrationGroups) {
    for (const number of group) {
      const choice = byNumber.get(number);
      if (!choice || used.has(number) || unusablePinkIllustrationSlots.has(number)) continue;
      arranged.push(choice);
      used.add(number);
    }
  }

  for (const choice of choices) {
    const number = Number(choice.id.slice(-3));
    if (used.has(number) || unusablePinkIllustrationSlots.has(number)) continue;
    arranged.push(choice);
    used.add(number);
  }

  return arranged;
};

const pixelArtAdditions = namedIcons("retro-pixel", [
  { number: 183, label: "Pixel heart" },
  { number: 184, label: "Pixel cat" },
  { number: 185, label: "Pixel star" },
  { number: 186, label: "Pixel shooting star" },
  { number: 187, label: "Green star heart" },
  { number: 188, label: "Pixel dinosaur" },
  { number: 189, label: "Pixel music note" },
]);

/* These pixel drawings were originally mixed into the pink illustration
   sheet. Keep their saved files and IDs intact, but show them only in Pixel. */
const pinkIllustrationChoices = [
  ...numberedIcons("pink-iphone", 598, "Illustration icon"),
  ...pinkStickerAdditions,
  ...pinkDriveAdditions,
];

const pinkPixelIllustrationChoices = pinkIllustrationChoices
  .filter((choice) => pinkPixelIllustrationNumbers.has(Number(choice.id.slice(-3))))
  .filter((choice) => !unusablePinkIllustrationSlots.has(Number(choice.id.slice(-3))))
  .map((choice) => ({
    ...choice,
    label: `Pixel illustration ${Number(choice.id.slice(-3))}`,
  }));

const pinkIllustrationOnlyChoices = pinkIllustrationChoices.filter(
  (choice) => !pinkPixelIllustrationNumbers.has(Number(choice.id.slice(-3)))
);

const folderDesignAdditions = namedIcons("folder-art", [
  { number: 1, label: "Pastel folder set" },
  { number: 2, label: "Sky blue folder set" },
  { number: 3, label: "Pink folder set" },
  { number: 4, label: "Starlight folder" },
  { number: 5, label: "Glossy purple folder" },
  { number: 6, label: "Pixel night sky folder" },
  { number: 7, label: "Pink leopard folder" },
  { number: 8, label: "Cow print folder" },
  { number: 9, label: "Blue leopard folder" },
  { number: 10, label: "Heart cow print folder" },
  { number: 11, label: "Pink file set" },
  { number: 12, label: "Brown leopard folder" },
  { number: 13, label: "Fur folder with ribbon" },
]);

/**
 * Build one browseable category from one emoji sheet. Keeping the original cell
 * number in the URL makes replacements easy to track back to the source sheet.
 * A few slots are deliberately omitted: they are duplicates, an empty cell, or
 * a stray pixel rather than a usable icon. The generated image files use the
 * shared transparent 160px canvas described at the top of this catalog.
 */
const emojiSheet = (
  collection: Extract<WorkspaceIconCollectionId, `emoji-${string}`>,
  label: string,
  lastStableNumber: number,
  extraLabels: Record<number, string> = {}
): WorkspaceIconChoice[] =>
  Array.from({ length: lastStableNumber }, (_, index) => index + 1)
    // These two repeated drawings are visually identical to earlier cells.
    .filter((number) => !(collection === "emoji-people" && number === 138))
    .filter((number) => !(collection === "emoji-nature" && number === 56))
    // Source row 4 has nine centered moon-and-star designs; slot 040 is kept
    // as a complete legacy fallback image but is not offered as a duplicate.
    .filter((number) => !(collection === "emoji-nature" && number === 40))
    // These final slots contain a stray transparent pixel or an empty grid cell.
    .filter((number) => !(collection === "emoji-objects" && number === 72))
    .filter((number) => !(collection === "emoji-objects" && number === 140))
    // These two source cells were never exported, so hiding them prevents a
    // broken-image tile from appearing in the lifestyle-and-symbols picker.
    .filter((number) => !(collection === "emoji-objects" && number === 121))
    .filter((number) => !(collection === "emoji-objects" && number === 130))
    .map((number) => ({
      id: `${collection}-${String(number).padStart(3, "0")}`,
      // The distorted face artwork alone needs a smaller drawing so its round
      // face matches neighboring expressions. Heart decorations keep source size.
      src: workspaceIconAssetPath(
        collection,
        collection === "emoji-expressions" && number === 146
          ? "146-balanced.webp"
          : `${String(number).padStart(3, "0")}.webp`
      ),
      label: extraLabels[number] ?? `${label} ${number}`,
    }));

const expressionEmojis = emojiSheet("emoji-expressions", "Faces & hands", 146, {
  141: "Dotted-line face",
  142: "Fight cloud",
  143: "Feverish face with hearts",
  // 144–150은 Drive 이미지에서 표정 하나씩 잘라 배경을 정리한 아이콘입니다.
  144: "Face with tongue",
  145: "Dizzy face",
  146: "Distorted face",
});

/**
 * Keep each stored icon URL stable while showing newer faces beside similar
 * expressions. This makes the picker browse by facial expression rather than
 * hiding every recent face at the end of the numbered source sheet.
 */
const expressionFaceInsertions: Readonly<Record<number, readonly number[]>> = {
  26: [144], // Put the tongue-out, zany face beside its playful lookalikes.
  48: [142], // The comic fight cloud belongs beside the angry face.
  53: [146], // Put the wide-eyed distorted face beside surprised faces.
  63: [141], // Put the dotted outline face beside thinking and quiet faces.
  84: [145], // Keep the dizzy face near the unwell expressions.
  87: [143], // Put the feverish, heart-decorated face with the sick faces.
};

const orderedExpressionEmojis: WorkspaceIconChoice[] = (() => {
  const emojiByNumber = new Map(
    expressionEmojis.map((choice) => [Number(choice.id.slice(-3)), choice] as const)
  );
  const insertedNumbers = new Set(Object.values(expressionFaceInsertions).flat());
  const ordered: WorkspaceIconChoice[] = [];

  for (const choice of expressionEmojis) {
    const number = Number(choice.id.slice(-3));
    if (insertedNumbers.has(number)) continue;

    ordered.push(choice);
    for (const nearbyNumber of expressionFaceInsertions[number] ?? []) {
      const nearbyChoice = emojiByNumber.get(nearbyNumber);
      if (nearbyChoice) ordered.push(nearbyChoice);
    }
  }

  return ordered;
})();
const natureEmojis = emojiSheet("emoji-nature", "Nature & food", 141, {
  141: "Jellyfish",
});

const curatedWorkspaceIconCollections: Record<WorkspaceIconCollectionId, WorkspaceIconChoice[]> = {
  "pink-iphone": arrangePinkIllustrations(pinkIllustrationOnlyChoices),
  "retro-pixel": [
    ...numberedIcons("retro-pixel", 182, "Retro pixel"),
    ...pixelArtAdditions,
    ...pinkPixelIllustrationChoices,
  ],
  "folder-art": folderDesignAdditions,
  "emoji-expressions": orderedExpressionEmojis,
  "emoji-people": emojiSheet("emoji-people", "People & animals", 140),
  "emoji-nature": natureEmojis,
  "emoji-food-travel": emojiSheet("emoji-food-travel", "Food & travel", 140),
  // Basic Emoticon 05 uses two centered rows of nine icons after item 90.
  // The old uniform ten-column crops split the hearts and red symbols across
  // neighboring cells. Slots 091–108 keep their saved URLs, with each image
  // recropped around the complete original artwork.
  "emoji-objects": emojiSheet("emoji-objects", "Objects & symbols", 140),
  "outline-icons": outlineIconChoices,
  "glassday-icons": glassdayIconChoices,
};

type AssetCollectionId = Exclude<WorkspaceIconCollectionId, "outline-icons">;

/**
 * The files physically inside workspace-icons category folders determine which
 * picker tab shows them. Curated entries retain their labels; the generated
 * manifest determines order from each category's ORDER.txt and then filenames.
 * Any file moved or added by hand is discovered from its new folder.
 */
export const workspaceIconCollections: Record<WorkspaceIconCollectionId, WorkspaceIconChoice[]> = {
  ...Object.fromEntries(
    (Object.keys(workspaceIconManifest) as AssetCollectionId[]).map((collection) => {
      const curatedByPath = new Map(
        curatedWorkspaceIconCollections[collection].map((choice) => [choice.src, choice] as const)
      );
      const folderChoices = workspaceIconManifest[collection].map((src) => {
        const curated = curatedByPath.get(src);
        if (curated) return curated;

        const filename = src.split("/").pop() ?? src;
        const readableName = filename
          .replace(/\.(avif|gif|jpe?g|png|webp)$/i, "")
          .replace(/^(pink|retro)-/, "")
          .replace(/[-_]+/g, " ");
        return {
          id: `${collection}-${filename}`,
          src,
          label: `Icon ${readableName}`,
        };
      });

      return [collection, folderChoices];
    })
  ) as Record<AssetCollectionId, WorkspaceIconChoice[]>,
  "outline-icons": curatedWorkspaceIconCollections["outline-icons"],
};

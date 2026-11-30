<!--
  TcgoLoader: the TCGo logo as a loading indicator.

  Paths are traced from public/tcgo_sprites_white.png (2048px), so the
  wordmark matches the navbar logo. Two variants:
    - "wordmark" (default): TCGo with all its sparkles, for page and section
      loading.
    - "mark": just the red "o" and its sparkles, for buttons, inline and
      anything under ~28px tall.

  Motion (Emil Kowalski's guidelines): only transform and opacity animate.
  The loading cue is a glint that runs round the red "o" at a constant
  (linear) speed, the way a spinner does; the sparkles twinkle in turn,
  clockwise, with an ease-out pop. The letters never move, so the brand
  stays readable. prefers-reduced-motion swaps all of that for a slow
  opacity pulse, which still says "loading" without movement.

  Usage:
    <TcgoLoader />                       // 40px wordmark
    <TcgoLoader size="lg" />             // xs | sm | md | lg | xl
    <TcgoLoader variant="mark" size="xs" />
    <TcgoLoader :size="120" label="Loading prices" :delay="200" />
  `delay` (ms) holds the loader invisible briefly so fast loads don't flash.
-->
<template>
  <span
    role="status"
    class="tcgo-loader"
    :style="{ height: `${heightPx}px`, '--tcgo-loader-delay': `${delay}ms` }"
  >
    <svg
      :viewBox="variant === 'mark' ? MARK_VIEWBOX : WORDMARK_VIEWBOX"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <clipPath :id="ringClipId">
          <path :d="RING" clip-rule="evenodd" />
        </clipPath>
        <linearGradient :id="glintGradId" x1="0.1" y1="1" x2="1" y2="0.15">
          <stop offset="0" stop-color="#fff" stop-opacity="0.6" />
          <stop offset="1" stop-color="#fff" stop-opacity="0" />
        </linearGradient>
      </defs>

      <g v-if="variant === 'wordmark'" class="tcgo-loader__letters">
        <path d="M320 1208C305 1206 295 1201 291 1192C287 1182 291 1158 302 1126C310 1102 314 1091 318 1080C320 1074 326 1058 330 1046C334 1033 341 1015 344 1005C360 959 373 919 373 915C373 908 371 906 367 903C364 902 359 902 309 901C279 901 252 901 249 901C230 899 220 886 224 867C229 843 254 823 283 819C292 818 618 818 628 819C644 821 657 829 660 838C663 844 663 855 660 863C655 880 641 893 622 898C615 900 612 900 559 901C508 902 503 902 500 903C490 907 488 911 478 940C474 953 465 977 460 994C450 1019 435 1064 432 1072C432 1073 427 1086 423 1099C398 1170 393 1180 377 1192C359 1205 342 1210 320 1208Z" />
        <path d="M753 1208C712 1205 675 1197 652 1186C631 1175 611 1154 603 1134C584 1080 620 973 681 903C718 860 764 833 820 823C848 818 846 818 942 817C1027 817 1032 817 1042 819C1068 824 1079 832 1079 849C1079 870 1067 888 1046 897C1032 903 1024 903 941 903C864 902 853 902 834 907C806 913 782 926 765 944C744 966 728 995 719 1028C709 1061 711 1086 724 1100C740 1118 785 1126 857 1123C940 1120 953 1120 964 1130C972 1136 974 1149 969 1162C966 1172 964 1175 957 1182C942 1198 919 1205 874 1208C857 1209 773 1209 753 1208Z" />
        <path d="M1165 1208C1143 1207 1114 1202 1100 1197C1069 1188 1044 1168 1032 1146C1025 1131 1021 1106 1023 1084C1030 1008 1070 928 1127 876C1164 843 1198 828 1258 818L1274 816L1359 815C1449 815 1454 815 1469 820C1488 826 1496 837 1492 856C1488 876 1474 892 1454 897C1440 901 1409 902 1336 900C1271 898 1248 901 1219 916C1193 930 1171 954 1154 988C1139 1021 1131 1060 1136 1082C1141 1108 1159 1120 1198 1124C1246 1130 1296 1120 1318 1101C1329 1090 1335 1072 1329 1065C1325 1060 1324 1060 1288 1059C1257 1058 1255 1058 1250 1056C1229 1048 1224 1030 1238 1008C1248 992 1264 982 1288 979C1301 976 1405 976 1417 978C1431 981 1441 988 1444 996C1447 1005 1444 1023 1430 1067C1402 1159 1366 1194 1289 1206C1272 1208 1270 1208 1225 1208C1199 1209 1172 1208 1165 1208Z" />
      </g>

      <!-- The red "o" and the glint running round it. -->
      <path :d="RING" fill="#F32531" fill-rule="evenodd" />
      <g :clip-path="`url(#${ringClipId})`">
        <g transform="translate(1655 1045)">
          <path
            class="tcgo-loader__glint"
            d="M0 0L270 0A270 270 0 0 1 47 266Z"
            :fill="`url(#${glintGradId})`"
          />
        </g>
      </g>

      <!-- Sparkles, in clockwise order (--i sets when each one twinkles). -->
      <template v-if="variant === 'wordmark'">
        <path class="tcgo-loader__sparkle" style="--i: 0" fill="#FBBF2A" d="M569 732C569 731 568 730 568 729C568 728 567 723 565 718C556 690 547 680 521 672C507 668 507 667 507 665C507 663 509 662 512 661C535 655 542 652 550 644C558 635 565 621 569 605C572 594 576 594 578 606C581 623 588 638 594 644C599 650 612 656 624 660C638 664 638 666 625 671C598 679 589 688 580 716C578 724 576 730 575 731C574 733 571 733 569 732Z" />
        <circle class="tcgo-loader__sparkle" style="--i: 1" fill="#FBBF2A" cx="455" cy="700" r="11" />
      </template>
      <path class="tcgo-loader__sparkle tcgo-loader__sparkle--white" :style="{ '--i': variant === 'mark' ? 0 : 2 }" d="M1517 725C1515 722 1512 718 1509 716C1504 713 1504 713 1506 711C1511 708 1516 703 1518 699C1521 695 1521 695 1524 701C1526 703 1529 706 1531 708C1539 713 1539 713 1535 715C1530 717 1523 724 1522 728C1522 731 1521 731 1517 725Z" />
      <path class="tcgo-loader__sparkle" style="--i: 3" fill="#F32531" d="M1630 788C1630 788 1628 783 1627 778C1625 773 1622 764 1620 759C1612 740 1602 732 1579 724C1562 719 1562 716 1580 710C1597 705 1603 702 1609 695C1617 686 1626 667 1628 654C1629 650 1631 648 1633 648C1634 648 1635 649 1639 663C1648 693 1657 702 1686 711C1702 716 1702 718 1687 723C1671 728 1664 732 1657 739C1649 747 1646 753 1640 771C1634 788 1633 790 1630 788Z" />
      <circle class="tcgo-loader__sparkle" :style="{ '--i': variant === 'mark' ? 6 : 4 }" fill="#F32531" cx="1726" cy="775" r="13" />
      <template v-if="variant === 'wordmark'">
        <circle class="tcgo-loader__sparkle" style="--i: 5" fill="#F32531" cx="1541" cy="1308" r="16" />
        <path class="tcgo-loader__sparkle" style="--i: 6" fill="#FBBF2A" d="M1414 1350C1413 1349 1411 1344 1410 1338C1406 1326 1405 1322 1399 1314C1392 1305 1384 1299 1367 1294C1352 1289 1352 1286 1369 1281C1375 1280 1382 1278 1385 1276C1398 1270 1408 1254 1413 1232C1413 1228 1414 1228 1416 1228C1418 1228 1419 1228 1421 1238C1425 1252 1429 1260 1435 1268C1442 1275 1446 1277 1460 1281C1473 1285 1474 1286 1474 1288C1474 1291 1472 1292 1463 1295C1444 1299 1435 1307 1428 1321C1424 1329 1420 1342 1420 1346C1420 1347 1419 1348 1418 1349C1416 1351 1416 1351 1414 1350Z" />
        <circle class="tcgo-loader__sparkle" style="--i: 7" fill="#FBBF2A" cx="625" cy="1277" r="11" />
        <path class="tcgo-loader__sparkle tcgo-loader__sparkle--white" style="--i: 8" d="M511 1277C506 1262 504 1259 498 1252C491 1245 486 1242 476 1240C463 1237 463 1234 477 1230C498 1225 508 1214 513 1190C515 1181 516 1180 518 1188C526 1218 533 1226 557 1232C561 1233 563 1235 563 1235C562 1236 558 1238 553 1240C532 1247 523 1257 520 1277C519 1287 518 1288 516 1288C515 1288 514 1286 511 1277Z" />
      </template>
    </svg>
    <span class="sr-only">{{ label }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed, useId } from "vue";

type Size = "xs" | "sm" | "md" | "lg" | "xl";

const props = withDefaults(
  defineProps<{
    /** Named size, or a height in px. */
    size?: Size | number;
    variant?: "wordmark" | "mark";
    /** Read out by screen readers. */
    label?: string;
    /** ms before the loader fades in, so quick loads don't flash it. */
    delay?: number;
  }>(),
  { size: "md", variant: "wordmark", label: "Loading", delay: 0 },
);

// Heights in px. The mark is taller than wide, the wordmark about 2:1.
const HEIGHTS: Record<"wordmark" | "mark", Record<Size, number>> = {
  wordmark: { xs: 20, sm: 28, md: 40, lg: 64, xl: 96 },
  mark: { xs: 16, sm: 20, md: 28, lg: 40, xl: 56 },
};

const heightPx = computed(() =>
  typeof props.size === "number"
    ? props.size
    : HEIGHTS[props.variant][props.size] ?? HEIGHTS[props.variant].md,
);

// Coordinates are the 2048px sprite's own; the viewBox crops to the logo.
const WORDMARK_VIEWBOX = "210 590 1660 775";
const MARK_VIEWBOX = "1445 630 420 595";
const RING = "M1574 1207C1528 1203 1500 1194 1483 1177C1467 1161 1460 1140 1463 1109C1468 1055 1492 997 1530 952C1548 931 1560 921 1587 906C1613 892 1647 885 1698 884C1753 883 1784 888 1811 901C1829 910 1842 926 1847 946C1854 973 1851 1000 1837 1043C1826 1075 1816 1096 1798 1123C1787 1139 1780 1147 1765 1160C1749 1174 1744 1178 1728 1186C1703 1198 1677 1204 1645 1207C1630 1208 1589 1208 1574 1207ZM1665 1129C1681 1125 1687 1122 1698 1116C1714 1104 1727 1088 1738 1067C1754 1032 1761 999 1755 981C1752 969 1744 963 1728 959C1720 957 1718 956 1693 956C1664 956 1656 957 1642 962C1619 969 1604 981 1588 1006C1567 1037 1553 1088 1559 1109C1561 1116 1566 1121 1574 1125C1587 1132 1596 1133 1628 1133C1653 1132 1654 1132 1665 1129Z";

// Per-instance ids so several loaders on one page don't share a clip path.
const uid = useId();
const ringClipId = `tcgo-loader-ring-${uid}`;
const glintGradId = `tcgo-loader-glint-${uid}`;
</script>

<style scoped>
.tcgo-loader {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 0;
  vertical-align: middle;
  /* Letters follow the logo: graphite on light, near-white on dark. */
  color: #45464a;
  animation: tcgo-loader-appear 200ms ease-out var(--tcgo-loader-delay) both;
}
:root.dark .tcgo-loader {
  color: #f4f4f5;
}
.tcgo-loader svg {
  height: 100%;
  width: auto;
  overflow: visible;
}
.tcgo-loader__letters {
  fill: currentColor;
}

/* Glint: constant speed, like any spinner. Rotates round the "o"'s centre
   (its parent group is translated there). */
.tcgo-loader__glint {
  animation: tcgo-loader-spin 1.1s linear infinite;
}

/* Sparkles rest small and dim, then pop one after another. A full lap of
   nine sparkles takes one 2.16s cycle. */
.tcgo-loader__sparkle {
  transform-box: fill-box;
  transform-origin: center;
  animation: tcgo-loader-twinkle 2.16s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  animation-delay: calc(var(--i, 0) * 0.24s);
  opacity: 0.45;
  transform: scale(0.7);
}
.tcgo-loader__sparkle--white {
  /* White on dark, as in the logo; soft grey on light so it still shows. */
  fill: #c4c4cc;
}
:root.dark .tcgo-loader__sparkle--white {
  fill: #fff;
}

@keyframes tcgo-loader-appear {
  from {
    opacity: 0;
  }
}
@keyframes tcgo-loader-spin {
  to {
    transform: rotate(360deg);
  }
}
@keyframes tcgo-loader-twinkle {
  0% {
    opacity: 0.45;
    transform: scale(0.7) rotate(0deg);
  }
  12% {
    opacity: 1;
    transform: scale(1.15) rotate(20deg);
  }
  30% {
    opacity: 1;
    transform: scale(1) rotate(0deg);
  }
  55%,
  100% {
    opacity: 0.45;
    transform: scale(0.7) rotate(0deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .tcgo-loader__glint {
    animation: none;
    opacity: 0;
  }
  .tcgo-loader__sparkle {
    animation: none;
    opacity: 1;
    transform: none;
  }
  .tcgo-loader svg {
    animation: tcgo-loader-pulse 1.4s ease-in-out infinite alternate;
  }
}
@keyframes tcgo-loader-pulse {
  to {
    opacity: 0.45;
  }
}
</style>

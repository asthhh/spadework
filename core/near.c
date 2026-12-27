// How far is a hole from a buried line? The browser, the owner's server and the big check all run this one file.
//
// The caller fills buf() with numbers and calls margins():
//   each hole:  k, then k corners x y          (metres, any simple polygon)
//   each line:  x0 y0 x1 y1 depth_cm keep_m    (keep_m: how much room the owner wants)
//   each move:  dx dy                          (the hole is tried at every move)
// Afterwards buf()[i] is the room left at move i: distance to the nearest line minus the room its owner wants.
// Zero or more means "nothing of ours in the way". FAR means there was nothing to measure.
#define ROOM 60000
#define FAR 1e6
static double B[ROOM], OUT[512];
double *buf(void) { return B; }
int room(void) { return ROOM; }

static double lo(double a, double b) { return a < b ? a : b; }
static double hi(double a, double b) { return a > b ? a : b; }

static double point_to_line(double px, double py, const double *s) {
  double vx = s[2] - s[0], vy = s[3] - s[1], len = vx * vx + vy * vy;
  double t = len > 0 ? ((px - s[0]) * vx + (py - s[1]) * vy) / len : 0;
  t = lo(hi(t, 0), 1);
  double dx = px - s[0] - t * vx, dy = py - s[1] - t * vy;
  return dx * dx + dy * dy;
}

static double side(double ax, double ay, double bx, double by, double px, double py) { return (bx - ax) * (py - ay) - (by - ay) * (px - ax); }

// Squared distance between the edge a-b and the line s. Zero when they cross.
static double edge_to_line(double ax, double ay, double bx, double by, const double *s) {
  double e[4] = {ax, ay, bx, by};
  double p = side(ax, ay, bx, by, s[0], s[1]), q = side(ax, ay, bx, by, s[2], s[3]);
  double u = side(s[0], s[1], s[2], s[3], ax, ay), v = side(s[0], s[1], s[2], s[3], bx, by);
  if (((p > 0) != (q > 0)) && ((u > 0) != (v > 0))) return 0;
  return lo(lo(point_to_line(ax, ay, s), point_to_line(bx, by, s)), lo(point_to_line(s[0], s[1], e), point_to_line(s[2], s[3], e)));
}

static int inside(const double *c, int k, double dx, double dy, double px, double py) {
  int in = 0;
  for (int i = 0, j = k - 1; i < k; j = i++) {
    double xi = c[2 * i] + dx, yi = c[2 * i + 1] + dy, xj = c[2 * j] + dx, yj = c[2 * j + 1] + dy;
    if ((yi > py) != (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) in = !in;
  }
  return in;
}

// Metres from one hole, moved by dx dy, to one line.
static double hole_to_line(const double *c, int k, double dx, double dy, const double *s) {
  if (inside(c, k, dx, dy, s[0], s[1])) return 0;
  double best = FAR * FAR;
  for (int i = 0, j = k - 1; i < k; j = i++)
    best = lo(best, edge_to_line(c[2 * j] + dx, c[2 * j + 1] + dy, c[2 * i] + dx, c[2 * i + 1] + dy, s));
  return __builtin_sqrt(best);
}

// dig_cm: how deep the hole is. over_cm: a line at least this far below the bottom of the hole does not count.
int margins(int holes, int lines, int moves, double dig_cm, double over_cm) {
  int at = 0;
  for (int h = 0; h < holes; h++) at += 1 + 2 * (int)B[at];
  const double *L = B + at, *M = L + 6 * lines;
  if (moves > 512 || at + 6 * lines + 2 * moves > ROOM) return -1;
  for (int m = 0; m < moves; m++) {
    double left = FAR;
    for (int h = 0, p = 0; h < holes; p += 1 + 2 * (int)B[p], h++) {
      const double *c = B + p + 1, dx = M[2 * m], dy = M[2 * m + 1];
      int k = (int)B[p];
      double r = 0;
      for (int i = 1; i < k; i++) r = hi(r, (c[2 * i] - c[0]) * (c[2 * i] - c[0]) + (c[2 * i + 1] - c[1]) * (c[2 * i + 1] - c[1]));
      r = __builtin_sqrt(r);
      for (int i = 0; i < lines; i++) {
        const double *s = L + 6 * i;
        if (s[4] >= dig_cm + over_cm) continue;
        // The whole hole lies within r of its first corner. A line too far from there to matter is skipped.
        if (__builtin_sqrt(point_to_line(c[0] + dx, c[1] + dy, s)) - r - s[5] > left) continue;
        left = lo(left, hole_to_line(c, k, dx, dy, s) - s[5]);
      }
    }
    OUT[m] = left;
  }
  for (int m = 0; m < moves; m++) B[m] = OUT[m];
  return moves;
}

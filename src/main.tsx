import { StrictMode, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

type View = "cards" | "weekly" | "grocery";

type Recipe = {
  id: string;
  name: string;
  steps: string[];
};

type DayPlan = {
  day: string;
  short: string;
  recipeIds: string[];
};

type RecipeDraft = {
  name: string;
  stepsText: string;
};

type GroceryNotes = Record<string, string>;
type GroceryCategory = "vegetables" | "meat & seafood";
type ExtractedGroceries = Record<GroceryCategory, string[]>;

const STORAGE_KEYS = {
  recipes: "dinner-recipes:v3:recipes",
  plan: "dinner-recipes:v3:weekly-plan",
  grocery: "dinner-recipes:v3:grocery-notes",
};

const DAYS = [
  { day: "周一", short: "MON" },
  { day: "周二", short: "TUE" },
  { day: "周三", short: "WED" },
  { day: "周四", short: "THU" },
  { day: "周五", short: "FRI" },
  { day: "周六", short: "SAT" },
  { day: "周日", short: "SUN" },
];
const MAX_DISHES_PER_DAY = 4;

const GROCERY_KEYWORDS: Record<GroceryCategory, string[]> = {
  vegetables: [
    "番茄",
    "西红柿",
    "土豆",
    "马铃薯",
    "胡萝卜",
    "西兰花",
    "青菜",
    "小青菜",
    "白菜",
    "菠菜",
    "生菜",
    "油麦菜",
    "黄瓜",
    "茄子",
    "豆角",
    "四季豆",
    "蘑菇",
    "香菇",
    "金针菇",
    "洋葱",
    "葱",
    "姜",
    "蒜",
    "紫菜",
    "冬瓜",
    "南瓜",
    "莲藕",
    "芹菜",
    "青椒",
    "彩椒",
    "辣椒",
    "韭菜",
    "娃娃菜",
    "莴笋",
    "笋",
    "玉米",
  ],
  "meat & seafood": [
    "鸡翅",
    "鸡肉",
    "鸡腿",
    "鸡胸",
    "鸡蛋",
    "蛋",
    "牛肉",
    "猪肉",
    "排骨",
    "五花肉",
    "肉末",
    "鱼",
    "鲈鱼",
    "虾",
    "虾仁",
    "虾皮",
    "鸭",
    "鸭肉",
    "羊肉",
    "培根",
    "火腿",
  ],
};

const INGREDIENT_ALIASES: Record<string, string> = {
  西红柿: "番茄",
  马铃薯: "土豆",
  蛋: "鸡蛋",
  鲈鱼: "鱼",
};

const sampleRecipes: Recipe[] = [
  { id: "sample-tomato-egg", name: "番茄炒蛋", steps: ["番茄切块，鸡蛋打散。", "先炒鸡蛋盛出，再炒番茄出汁。", "倒回鸡蛋翻匀，调味后出锅。"] },
  { id: "sample-chicken-wings", name: "红烧鸡翅", steps: ["鸡翅划口焯水。", "锅中煎至两面微黄。", "加入调味料和清水，小火收汁。"] },
  { id: "sample-broccoli", name: "蒜蓉西兰花", steps: ["西兰花切小朵焯水。", "蒜末爆香。", "倒入西兰花快炒调味。"] },
  { id: "sample-fish", name: "清蒸鲈鱼", steps: ["鱼处理干净，铺葱姜。", "大火蒸熟后倒掉盘中水。", "淋豉油和热油。"] },
  { id: "sample-soup", name: "紫菜蛋花汤", steps: ["水开后放入紫菜。", "淋入蛋液形成蛋花。", "调味后撒葱花。"] },
  { id: "sample-beef-potato", name: "土豆炖牛肉", steps: ["牛肉焯水，土豆胡萝卜切块。", "牛肉加调味料炖至软烂。", "加入土豆胡萝卜继续炖熟。"] },
  { id: "sample-greens", name: "清炒小青菜", steps: ["青菜洗净沥干。", "蒜末爆香后下青菜。", "大火快炒至断生。"] },
  { id: "sample-shrimp", name: "虾仁滑蛋", steps: ["虾仁简单腌制，鸡蛋打散。", "先炒虾仁至变色。", "倒入蛋液小火滑熟。"] },
];

const emptyPlan = (): DayPlan[] => DAYS.map((item) => ({ ...item, recipeIds: [] }));
const emptyGroceryNotes = (): GroceryNotes => Object.fromEntries(DAYS.map((item) => [item.day, ""]));

function uid(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function normalizeGroceryNotes(value: unknown): GroceryNotes {
  const fallback = emptyGroceryNotes();
  if (!value || typeof value !== "object") return fallback;

  return Object.fromEntries(
    DAYS.map(({ day }) => {
      const dayValue = (value as Record<string, unknown>)[day];
      if (Array.isArray(dayValue)) {
        const text = dayValue
          .map((item) => {
            if (!item || typeof item !== "object") return null;
            const candidate = item as { name?: unknown; qty?: unknown };
            const name = typeof candidate.name === "string" ? candidate.name.trim() : "";
            const qty = typeof candidate.qty === "string" ? candidate.qty.trim() : "";
            return [name, qty].filter(Boolean).join(" ");
          })
          .filter(Boolean)
          .join("\n");
        return [day, text];
      }
      if (typeof dayValue === "string") {
        return [day, dayValue];
      }
      return [day, fallback[day]];
    }),
  );
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T) {
  localStorage.setItem(key, JSON.stringify(value));
}

function normalizeIngredientName(name: string) {
  return INGREDIENT_ALIASES[name] ?? name;
}

function extractGroceriesFromRecipes(recipes: Recipe[]): ExtractedGroceries {
  const text = recipes.map((recipe) => `${recipe.name} ${recipe.steps.join(" ")}`).join(" ");

  return (Object.keys(GROCERY_KEYWORDS) as GroceryCategory[]).reduce(
    (result, category) => {
      const items = new Set<string>();
      GROCERY_KEYWORDS[category].forEach((keyword) => {
        if (text.includes(keyword)) {
          items.add(normalizeIngredientName(keyword));
        }
      });
      return { ...result, [category]: Array.from(items) };
    },
    { vegetables: [], "meat & seafood": [] } as ExtractedGroceries,
  );
}

function App() {
  const [recipes, setRecipes] = useState<Recipe[]>(() => readStorage(STORAGE_KEYS.recipes, sampleRecipes));
  const [weeklyPlan, setWeeklyPlan] = useState<DayPlan[]>(() => readStorage(STORAGE_KEYS.plan, emptyPlan()));
  const [groceryNotes, setGroceryNotes] = useState<GroceryNotes>(() => normalizeGroceryNotes(readStorage<unknown>(STORAGE_KEYS.grocery, emptyGroceryNotes())));
  const [activeDayIndex, setActiveDayIndex] = useState(0);
  const [activeRecipeIndex, setActiveRecipeIndex] = useState(0);
  const [view, setView] = useState<View>("cards");
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => writeStorage(STORAGE_KEYS.recipes, recipes), [recipes]);
  useEffect(() => writeStorage(STORAGE_KEYS.plan, weeklyPlan), [weeklyPlan]);
  useEffect(() => writeStorage(STORAGE_KEYS.grocery, groceryNotes), [groceryNotes]);
  useEffect(() => {
    if (!toast) return;
    const timeoutId = window.setTimeout(() => setToast(""), 1800);
    return () => window.clearTimeout(timeoutId);
  }, [toast]);

  const recipeById = useMemo(() => new Map(recipes.map((recipe) => [recipe.id, recipe])), [recipes]);
  const activeRecipe = recipes[activeRecipeIndex] ?? recipes[0];
  const activeDay = weeklyPlan[activeDayIndex] ?? emptyPlan()[0];
  const activeDayRecipes = useMemo(
    () => activeDay.recipeIds.map((id) => recipeById.get(id)).filter(Boolean) as Recipe[],
    [activeDay.recipeIds, recipeById],
  );
  const autoGroceries = useMemo(() => extractGroceriesFromRecipes(activeDayRecipes), [activeDayRecipes]);
  const isCurrentRecipeInDay = activeRecipe ? activeDay.recipeIds.includes(activeRecipe.id) : false;

  function openCreateRecipe() {
    setEditingRecipe(null);
    setIsEditorOpen(true);
  }

  function saveRecipe(recipe: Recipe) {
    setRecipes((current) => {
      const exists = current.some((item) => item.id === recipe.id);
      const next = exists ? current.map((item) => (item.id === recipe.id ? recipe : item)) : [recipe, ...current];
      setActiveRecipeIndex(next.findIndex((item) => item.id === recipe.id));
      return next;
    });
    setView("cards");
    setIsEditorOpen(false);
    setEditingRecipe(null);
  }

  function deleteRecipe(recipeId: string) {
    setRecipes((current) => current.filter((recipe) => recipe.id !== recipeId));
    setWeeklyPlan((current) => current.map((day) => ({ ...day, recipeIds: day.recipeIds.filter((id) => id !== recipeId) })));
    setActiveRecipeIndex((current) => Math.max(0, Math.min(current, recipes.length - 2)));
  }

  function shiftRecipe(direction: -1 | 1) {
    setActiveRecipeIndex((current) => (recipes.length === 0 ? 0 : (current + direction + recipes.length) % recipes.length));
  }

  function toggleRecipeForActiveDay() {
    if (!activeRecipe) return;
    setWeeklyPlan((current) =>
      current.map((day, index) => {
        if (index !== activeDayIndex) return day;
        if (day.recipeIds.includes(activeRecipe.id)) {
          return { ...day, recipeIds: day.recipeIds.filter((id) => id !== activeRecipe.id) };
        }
        if (day.recipeIds.length >= MAX_DISHES_PER_DAY) return day;
        return { ...day, recipeIds: [...day.recipeIds, activeRecipe.id] };
      }),
    );
  }

  function removeRecipeFromDay(dayIndex: number, recipeId: string) {
    setWeeklyPlan((current) =>
      current.map((day, index) => (index === dayIndex ? { ...day, recipeIds: day.recipeIds.filter((id) => id !== recipeId) } : day)),
    );
  }

  function removeRecipeFromWeekly(dayIndex: number, recipeId: string) {
    removeRecipeFromDay(dayIndex, recipeId);
    setToast(`removed from ${weeklyPlan[dayIndex]?.short ?? "menu"}`);
  }

  function chooseDayFromWeekly(dayIndex: number) {
    setActiveDayIndex(dayIndex);
    setView("cards");
  }

  return (
    <div className="app-shell">
      <main className={view === "weekly" ? "phone-frame weekly-mode" : "phone-frame"}>
        {view !== "weekly" && <DayTabs activeDayIndex={activeDayIndex} onSelect={setActiveDayIndex} />}

        {view === "cards" && activeRecipe && (
          <CardView
            recipe={activeRecipe}
            recipeCount={recipes.length}
            recipeIndex={activeRecipeIndex}
            activeDay={activeDay}
            isInDay={isCurrentRecipeInDay}
            onPrev={() => shiftRecipe(-1)}
            onNext={() => shiftRecipe(1)}
            onToggle={toggleRecipeForActiveDay}
            onEdit={() => {
              setEditingRecipe(activeRecipe);
              setIsEditorOpen(true);
            }}
          />
        )}

        {view === "weekly" && (
          <WeeklyPoster
            weeklyPlan={weeklyPlan}
            recipeById={recipeById}
            onPickDay={chooseDayFromWeekly}
            onRemove={removeRecipeFromWeekly}
            onReset={() => {
              if (window.confirm("confirm reset weekly menu?")) {
                setWeeklyPlan(emptyPlan());
              }
            }}
          />
        )}

        {view === "grocery" && (
          <GroceryView
            activeDay={activeDay}
            autoGroceries={autoGroceries}
            value={groceryNotes[activeDay.day] ?? ""}
            onChange={(value) => setGroceryNotes((current) => ({ ...current, [activeDay.day]: value }))}
          />
        )}

        <nav className="bottom-nav" aria-label="底部导航">
          <button className={view === "grocery" ? "active cart-button" : "cart-button"} onClick={() => setView("grocery")}>my cart</button>
          <button className={view === "weekly" ? "active tomato" : "tomato"} onClick={() => setView("weekly")}>🍅</button>
          <button className="new-recipe-button" onClick={openCreateRecipe}>new recipe</button>
        </nav>

        {isEditorOpen && (
          <RecipeEditor
            recipe={editingRecipe}
            onClose={() => setIsEditorOpen(false)}
            onSave={saveRecipe}
            onDelete={(recipeId) => {
              deleteRecipe(recipeId);
              setIsEditorOpen(false);
              setEditingRecipe(null);
            }}
          />
        )}
        {toast && <div className="toast" role="status">{toast}</div>}
      </main>
    </div>
  );
}

function DayTabs({ activeDayIndex, onSelect }: { activeDayIndex: number; onSelect: (index: number) => void }) {
  return (
    <div className="day-tabs">
      {DAYS.map((item, index) => (
        <button key={item.day} className={activeDayIndex === index ? "active" : ""} onClick={() => onSelect(index)}>
          {item.short}
        </button>
      ))}
    </div>
  );
}

function CardView({
  recipe,
  recipeCount,
  recipeIndex,
  activeDay,
  isInDay,
  onPrev,
  onNext,
  onToggle,
  onEdit,
}: {
  recipe: Recipe;
  recipeCount: number;
  recipeIndex: number;
  activeDay: DayPlan;
  isInDay: boolean;
  onPrev: () => void;
  onNext: () => void;
  onToggle: () => void;
  onEdit: () => void;
}) {
  const isDayFull = activeDay.recipeIds.length >= MAX_DISHES_PER_DAY && !isInDay;

  return (
    <section className="card-view">
      <div className="recipe-carousel">
        <button className="arrow-button" onClick={onPrev} aria-label="上一道菜">‹</button>
        <article className="recipe-card">
          <div className="card-topline">
            <span className="recipe-card-name">✿ {recipe.name}</span>
            <span className="recipe-card-count">{recipeIndex + 1}/{recipeCount}</span>
          </div>
          <section>
            <ol className="steps-list">
              {recipe.steps.map((step, index) => <li key={`${recipe.id}-${index}`}>{step}</li>)}
            </ol>
          </section>
          <div className="card-actions">
            <button className="edit-button" onClick={onEdit}>edit</button>
            <button className={isInDay ? "join-button selected" : "join-button"} disabled={isDayFull} onClick={onToggle}>
              {isInDay ? "added" : "add"}
            </button>
          </div>
        </article>
        <button className="arrow-button" onClick={onNext} aria-label="下一道菜">›</button>
      </div>
    </section>
  );
}

function WeeklyPoster({
  weeklyPlan,
  recipeById,
  onPickDay,
  onRemove,
  onReset,
}: {
  weeklyPlan: DayPlan[];
  recipeById: Map<string, Recipe>;
  onPickDay: (index: number) => void;
  onRemove: (dayIndex: number, recipeId: string) => void;
  onReset: () => void;
}) {
  function downloadMenu() {
    const scale = 2;
    const width = 900;
    const height = 1300;
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const context = canvas.getContext("2d");
    if (!context) return;

    context.scale(scale, scale);
    context.fillStyle = "#f3a5d3";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "#111111";
    context.font = "italic 34px Georgia, serif";
    context.textAlign = "right";
    context.fillText("weekly menu", width - 58, 62);
    context.font = "900 104px Arial, sans-serif";
    context.textAlign = "left";
    context.fillText("DINNER", 58, 140);
    context.fillText("MENU", 58, 238);

    const columns = [80, 510];
    const rows = [340, 530, 720];
    context.strokeStyle = "rgba(17, 17, 17, 0.42)";
    context.fillStyle = "#111111";

    weeklyPlan.forEach((day, index) => {
      const isSunday = index === 6;
      const x = isSunday ? 280 : columns[index % 2];
      const y = isSunday ? 1010 : rows[Math.floor(index / 2)];
      const blockWidth = isSunday ? 340 : 310;
      const recipes = day.recipeIds.map((id) => recipeById.get(id)?.name).filter(Boolean) as string[];

      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + blockWidth, y);
      context.stroke();

      context.textAlign = "center";
      context.font = "900 42px Arial, sans-serif";
      context.fillText(day.short, x + blockWidth / 2, y + 48);
      context.font = "500 30px 'PingFang SC', 'Microsoft YaHei', Arial, sans-serif";
      recipes.forEach((name, dishIndex) => {
        context.fillText(name, x + blockWidth / 2, y + 94 + dishIndex * 40);
      });
    });

    const link = document.createElement("a");
    link.download = "weekly-menu.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  return (
    <section className="weekly-view">
      <div className="poster">
        <div className="poster-actions">
          <button onClick={onReset} aria-label="重置菜单">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6.2 8.2A7 7 0 1 1 5 12" />
              <path d="M6 4v4.5h4.5" />
            </svg>
          </button>
          <button onClick={downloadMenu} aria-label="下载菜单图片">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 4v10" />
              <path d="m8 10 4 4 4-4" />
              <path d="M5 19h14" />
            </svg>
          </button>
        </div>
        <p className="poster-kicker">weekly menu</p>
        <div className="poster-grid">
          {weeklyPlan.map((day, dayIndex) => {
            const recipes = day.recipeIds.map((id) => recipeById.get(id)).filter(Boolean) as Recipe[];
            return (
              <article key={day.day} className={day.short === "SUN" ? "poster-day sunday" : "poster-day"}>
                <button className="day-title" onClick={() => onPickDay(dayIndex)}>{day.short}</button>
                {recipes.length > 0 ? (
                  recipes.map((recipe) => (
                    <div className="poster-dish" key={recipe.id}>
                      <span>{recipe.name}</span>
                      <button onClick={() => onRemove(dayIndex, recipe.id)} aria-label={`remove ${recipe.name} from ${day.short}`}>×</button>
                    </div>
                  ))
                ) : (
                  <button className="poster-empty" onClick={() => onPickDay(dayIndex)}>add dishes</button>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function GroceryView({
  activeDay,
  autoGroceries,
  value,
  onChange,
}: {
  activeDay: DayPlan;
  autoGroceries: ExtractedGroceries;
  value: string;
  onChange: (value: string) => void;
}) {
  const hasAutoGroceries = Object.values(autoGroceries).some((items) => items.length > 0);

  return (
    <section className="grocery-view">
      <div className="grocery-receipt">
        <div className="grocery-paper-fold" />
        <h2 className="grocery-title">Grocery List</h2>
        <p className="grocery-subtitle">Today we need...</p>

        <div className="auto-grocery-list" aria-label={`${activeDay.short} auto grocery list`}>
          {hasAutoGroceries ? (
            (Object.keys(autoGroceries) as GroceryCategory[]).map((category) =>
              autoGroceries[category].length > 0 ? (
                <section className="auto-grocery-category" key={category}>
                  <p>{category}</p>
                  <div className="auto-grocery-items">
                    {autoGroceries[category].map((item) => (
                      <span key={item}>{item}</span>
                    ))}
                  </div>
                </section>
              ) : null,
            )
          ) : (
            <p className="auto-grocery-empty">choose dishes to fill this list</p>
          )}
        </div>

        <textarea
          className="grocery-receipt-textarea"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="extra item&#10;milk 1L"
          rows={12}
        />

        <div className="grocery-actions">
          <button className="grocery-button" onClick={() => onChange("")}>Clear</button>
        </div>

        <div className="grocery-total-row">
          <span>Ready to cook</span>
        </div>

        <p className="grocery-note">Please remember to eat well every day</p>
        <div className="grocery-barcode" />
      </div>
    </section>
  );
}

function RecipeEditor({
  recipe,
  onClose,
  onSave,
  onDelete,
}: {
  recipe: Recipe | null;
  onClose: () => void;
  onSave: (recipe: Recipe) => void;
  onDelete: (recipeId: string) => void;
}) {
  const [draft, setDraft] = useState<RecipeDraft>(() => ({
    name: recipe?.name ?? "",
    stepsText: recipe?.steps.join("\n") ?? "",
  }));

  const canSave = draft.name.trim() && draft.stepsText.trim();

  function submit() {
    if (!canSave) return;
    onSave({
      id: recipe?.id ?? uid("recipe"),
      name: draft.name.trim(),
      steps: draft.stepsText.split("\n").map((step) => step.trim()).filter(Boolean),
    });
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="recipe-editor">
        <div className="editor-header">
          <div>
            <p>{recipe ? "edit recipe" : "new recipe"}</p>
          </div>
          <button onClick={onClose}>close</button>
        </div>

        <label className="field">
          <span>recipe name</span>
          <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="例如：番茄炒蛋" />
        </label>

        <label className="field">
          <span>steps</span>
          <textarea value={draft.stepsText} onChange={(event) => setDraft({ ...draft, stepsText: event.target.value })} placeholder="每行写一个步骤" rows={8} />
        </label>

        <div className="editor-actions">
          {recipe && (
            <button
              className="danger-button"
              onClick={() => {
                if (window.confirm("confirm delete this recipe?")) {
                  onDelete(recipe.id);
                }
              }}
            >
              delete
            </button>
          )}
          <button onClick={onClose}>cancel</button>
          <button className="primary-button" disabled={!canSave} onClick={submit}>save</button>
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

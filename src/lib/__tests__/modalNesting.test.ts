/**
 * Guards against the iPhone-only "popup does nothing" bug.
 *
 * On iOS a React Native <Modal> is presented by the screen that owns it, and
 * a screen can present only one thing at a time. So if an open popup (a
 * <Modal> / <BrandSheet>) has a button that opens ANOTHER popup rendered
 * NEXT TO it (a sibling) instead of INSIDE it, iOS silently refuses to show
 * the second one — it worked on Android but the Create Game sheet's
 * Location / Date / Time fields did nothing on iPhone.
 *
 * (The native HitLitModalPresenter module in modules/ also fixes this at the
 * iOS level; this test keeps the JS side correct on its own too.)
 *
 * The rule checked here: when a popup's contents call `setX(...)` (directly or
 * through a local function such as `openLocationModal`) and a SIBLING popup's
 * `visible` depends on `x`, that sibling must be moved inside the popup.
 */
import * as fs from "fs";
import * as path from "path";
import * as ts from "typescript";

const SRC_DIR = path.resolve(__dirname, "../..");

function listTsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) {
      if (name !== "__tests__") out.push(...listTsxFiles(p));
    } else if (p.endsWith(".tsx")) {
      out.push(p);
    }
  }
  return out;
}

function tagNameOf(node: ts.Node): string | null {
  if (ts.isJsxElement(node)) return node.openingElement.tagName.getText();
  if (ts.isJsxSelfClosingElement(node)) return node.tagName.getText();
  return null;
}

// <Modal>, <BrandSheet>, or any component named …Modal / …Sheet.
function isPopupTag(tag: string | null): boolean {
  return !!tag && (tag === "Modal" || /(Modal|Sheet)$/.test(tag));
}

function attributesOf(node: ts.Node): ts.JsxAttributes | null {
  if (ts.isJsxElement(node)) return node.openingElement.attributes;
  if (ts.isJsxSelfClosingElement(node)) return node.attributes;
  return null;
}

function identifiersIn(node: ts.Node, out = new Set<string>()): Set<string> {
  if (ts.isIdentifier(node)) out.add(node.text);
  ts.forEachChild(node, (c) => identifiersIn(c, out));
  return out;
}

function findViolations(file: string): string[] {
  const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

  // const [x, setX] = useState(...)  →  setX → x
  const stateOfSetter = new Map<string, string>();
  // Local functions (`const open = () => {...}` / `function open() {...}`).
  const localFunctions = new Map<string, ts.Node>();
  const collect = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isArrayBindingPattern(node.name) && node.initializer && /useState/.test(node.initializer.getText())) {
      const [value, setter] = node.name.elements;
      if (value && setter && ts.isBindingElement(value) && ts.isBindingElement(setter) && ts.isIdentifier(value.name) && ts.isIdentifier(setter.name)) {
        stateOfSetter.set(setter.name.text, value.name.text);
      }
    }
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))) {
      localFunctions.set(node.name.text, node.initializer);
    }
    if (ts.isFunctionDeclaration(node) && node.name && !/^[A-Z]/.test(node.name.text)) {
      localFunctions.set(node.name.text, node);
    }
    ts.forEachChild(node, collect);
  };
  collect(source);

  // State values a subtree can turn "on" (setX(anything but false/null)),
  // following calls/references into local functions.
  const statesOpenedBy = (root: ts.Node): Set<string> => {
    const opened = new Set<string>();
    const seenFns = new Set<string>();
    const walk = (node: ts.Node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const state = stateOfSetter.get(node.expression.text);
        const arg = node.arguments[0];
        const turnsOff = !arg || arg.kind === ts.SyntaxKind.FalseKeyword || arg.kind === ts.SyntaxKind.NullKeyword;
        if (state && !turnsOff) opened.add(state);
      }
      if (ts.isIdentifier(node) && localFunctions.has(node.text) && !seenFns.has(node.text)) {
        seenFns.add(node.text);
        walk(localFunctions.get(node.text) as ts.Node);
      }
      ts.forEachChild(node, walk);
    };
    walk(root);
    return opened;
  };

  const violations: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxElement(node) || ts.isJsxFragment(node)) {
      const kids = node.children.filter((c) => ts.isJsxElement(c) || ts.isJsxSelfClosingElement(c));
      const popups = kids.filter((k) => isPopupTag(tagNameOf(k)));
      for (const container of popups) {
        if (!ts.isJsxElement(container)) continue; // no contents → can't open anything
        const opened = statesOpenedBy(container);
        if (!opened.size) continue;
        for (const sibling of popups) {
          if (sibling === container) continue;
          const visibleAttr = attributesOf(sibling)?.properties.find(
            (p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText() === "visible",
          );
          const expr = visibleAttr?.initializer;
          if (!expr) continue;
          const opener = [...identifiersIn(expr)].find((id) => opened.has(id));
          if (opener) {
            const { line } = source.getLineAndCharacterOfPosition(sibling.getStart());
            violations.push(
              `${path.relative(SRC_DIR, file)}:${line + 1} <${tagNameOf(sibling)}> is opened from inside <${tagNameOf(container)}> ` +
                `(via "${opener}") but rendered next to it — move it inside <${tagNameOf(container)}>.`,
            );
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return violations;
}

describe("modal nesting (iOS can't open a popup next to an open popup)", () => {
  it("every popup opened from inside another popup is rendered inside it", () => {
    const violations = listTsxFiles(SRC_DIR).flatMap(findViolations);
    expect(violations).toEqual([]);
  });
});

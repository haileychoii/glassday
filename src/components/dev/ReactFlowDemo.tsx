/**
 * 현재 Glassday의 실제 src 폴더를 React Flow 파일 트리로 보여준다.
 * EN: Render the real src folder as a navigable React Flow file tree.
 * Vite의 import.meta.glob이 프로젝트 안의 파일 목록을 읽어 오므로,
 * 파일을 추가하거나 옮기면 개발 서버를 다시 시작한 뒤 트리에 반영된다.
 * EN: Vite discovers project files; restart the dev server after adding or moving files.
 */
import { useMemo } from "react";
import {
  Background,
  Controls,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import "../../styles/app/dev-project-map.css";

// Vite가 현재 src 아래 실제 소스 파일을 찾아 그래프의 입력으로 사용한다.
// EN: Vite discovers real source files under src and uses them as graph input.
const sourceFiles = import.meta.glob<unknown>(
  "../../**/*.{ts,tsx,css,json,svg,md}",
);

type TreeEntry = {
  name: string;
  path: string;
  isFile: boolean;
  children: TreeEntry[];
};

type PositionedEntry = TreeEntry & { y: number };

function createFileTree(): TreeEntry {
  const root: TreeEntry = { name: "src", path: "src", isFile: false, children: [] };

  Object.keys(sourceFiles)
    .map((key) => key.replace(/^\.\.\/\.\.\//, ""))
    .sort((a, b) => a.localeCompare(b))
    .forEach((filePath) => {
      const parts = filePath.split("/");
      let current = root;
      let path = "src";

      parts.forEach((part, index) => {
        path = `${path}/${part}`;
        const isFile = index === parts.length - 1;
        let child = current.children.find((entry) => entry.name === part);

        if (!child) {
          child = { name: part, path, isFile, children: [] };
          current.children.push(child);
        }
        current = child;
      });
    });

  return root;
}

function positionTree(entry: TreeEntry, cursor = { value: 0 }): PositionedEntry {
  if (entry.isFile || entry.children.length === 0) {
    const positioned = { ...entry, y: cursor.value * 74 };
    cursor.value += 1;
    return positioned;
  }

  const positionedChildren = entry.children
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((child) => positionTree(child, cursor));
  const y = positionedChildren.length
    ? (positionedChildren[0].y + positionedChildren[positionedChildren.length - 1].y) / 2
    : cursor.value * 74;

  return { ...entry, y, children: positionedChildren };
}

function flattenTree(entry: PositionedEntry, depth = 0, nodes: Node[] = [], edges: Edge[] = []) {
  nodes.push({
    id: entry.path,
    position: { x: depth * 250, y: entry.y },
    data: { label: `${entry.isFile ? "📄" : "📁"}  ${entry.name}` },
    className: entry.isFile ? "project-tree-node project-tree-node--file" : "project-tree-node project-tree-node--folder",
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
  });

  entry.children.forEach((child) => {
    edges.push({
      id: `${entry.path}->${child.path}`,
      source: entry.path,
      target: child.path,
      type: "smoothstep",
    });
    flattenTree(child as PositionedEntry, depth + 1, nodes, edges);
  });

  return { nodes, edges };
}

export function ReactFlowDemo() {
  const { nodes, edges, fileCount } = useMemo(() => {
    const tree = positionTree(createFileTree());
    const graph = flattenTree(tree);
    return {
      ...graph,
      fileCount: graph.nodes.filter((node) => node.id !== "src" && node.className?.includes("--file")).length,
    };
  }, []);

  return (
    <main className="react-flow-demo">
      <header className="react-flow-demo__header">
        <div>
          <p className="react-flow-demo__eyebrow">GLASSDAY · PROJECT MAP</p>
          <h1>Project file structure</h1>
          <p>Shows the {fileCount} folders and source files under <code>src/</code> as a tree.</p>
        </div>
        <div className="react-flow-demo__legend" aria-label="Legend">
          <span>📁 Folder</span><span>📄 File</span><span>Lines show folder contents</span>
        </div>
      </header>

      <section className="react-flow-demo__canvas" aria-label="Glassday file tree">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable
          fitView
          fitViewOptions={{ padding: 0.18, minZoom: 0.08, maxZoom: 1 }}
          minZoom={0.04}
          maxZoom={1.5}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={24} size={1} />
          <MiniMap pannable zoomable />
          <Controls />
        </ReactFlow>
      </section>
      <p className="react-flow-demo__hint">Scroll to zoom and drag the canvas to move. Click a node to select a file or folder.</p>
    </main>
  );
}

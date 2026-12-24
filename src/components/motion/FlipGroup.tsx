"use client";

import { Component, createRef, type HTMLAttributes, type ReactNode } from "react";
import { prefersReducedMotion } from "./reduced";

type Props = HTMLAttributes<HTMLElement> & { as?: "div" | "ol" | "section"; watch: string; children: ReactNode };
type Snapshot = Map<string, { x: number; y: number }> | null;

const FLIP = "flip";

/**
 * Children marked `data-flip-id` glide to their new places whenever `watch` changes, and new ones fade in.
 * A class component because getSnapshotBeforeUpdate is the one hook that sees the old positions, including
 * any animation still running, which is what makes a change halfway through carry on without a jump.
 */
export class FlipGroup extends Component<Props> {
  root = createRef<HTMLElement>();

  items() { return [...(this.root.current?.querySelectorAll<HTMLElement>("[data-flip-id]") ?? [])]; }

  measure(element: HTMLElement) {
    const origin = this.root.current!.getBoundingClientRect(), rect = element.getBoundingClientRect();
    return { x: rect.left - origin.left, y: rect.top - origin.top };
  }

  getSnapshotBeforeUpdate(previous: Props): Snapshot {
    if (previous.watch === this.props.watch) return null;
    return new Map(this.items().map((element) => [element.dataset.flipId!, this.measure(element)]));
  }

  componentDidUpdate(_props: Props, _state: unknown, before: Snapshot) {
    if (!before) return;
    const items = this.items();
    for (const element of items) {
      // useSortable leaves its drag offset inline; the drop hands over to this animation.
      element.style.translate = "";
      for (const animation of element.getAnimations()) if (animation.id === FLIP) animation.cancel();
    }
    if (prefersReducedMotion()) return;
    const after = items.map((element) => this.measure(element));
    items.forEach((element, index) => {
      const old = before.get(element.dataset.flipId!);
      if (!old) { element.animate([{ opacity: 0, transform: "translateX(18px)", offset: 0 }], { id: FLIP, duration: 220, easing: "ease-out" }); return; }
      const x = old.x - after[index].x, y = old.y - after[index].y;
      if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) return;
      element.animate([{ transform: `translate(${x}px, ${y}px)`, offset: 0 }], { id: FLIP, duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" });
    });
  }

  render() {
    const { as: Tag = "div", watch: _watch, children, ...rest } = this.props;
    // One ref for the three allowed tags; all of them are HTMLElement.
    return <Tag {...rest} ref={this.root as never}>{children}</Tag>;
  }
}

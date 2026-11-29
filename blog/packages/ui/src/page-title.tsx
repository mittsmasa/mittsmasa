import type { ReactNode } from "react";
import { css, cx } from "../styled-system/css";
import { visuallyHidden as visuallyHiddenStyle } from "../styled-system/patterns";

type Props = {
  children: ReactNode;
  visuallyHidden?: boolean;
};

export function PageTitle({ children, visuallyHidden = false }: Props) {
  return (
    <h1
      className={cx(
        css({
          margin: "none",
          textStyle: "pageTitle",
        }),
        visuallyHidden && visuallyHiddenStyle(),
      )}
    >
      {children}
    </h1>
  );
}

import type {CardGuides} from './card-guides';
import type { PrintOptions } from './print-layout';
/** Persisted project schema (compatible with v1 Card Studio JSON files). */
export type ElementKind = 'text' | 'image' | 'shape' | 'frame';
export type Units = 'mm' | 'in' | 'px';
export interface CardElement {
  id: string; kind: ElementKind; name: string;
  x: number; y: number; w: number; h: number;
  locked: boolean; hidden: boolean;
  /** A child retains its ID and data; x/y are relative to its immediate parent frame. */
  parentId?:string;
  framePaddingLeft?:number;framePaddingRight?:number;framePaddingTop?:number;framePaddingBottom?:number;
  /** Align or stretch inside a region bounded by canvas edges or visible elements. */
  regionAlignX?:'none'|'start'|'center'|'end'|'stretch';
  regionAlignY?:'none'|'start'|'center'|'end'|'stretch';
  regionLeftId?:string;regionRightId?:string;regionTopId?:string;regionBottomId?:string;
  regionLeftMargin?:number;regionRightMargin?:number;regionTopMargin?:number;regionBottomMargin?:number;
  /** False for editor-only guides, bleed or cut lines. Missing means true for older projects. */
  includeInExport?: boolean;
  /** Include this element's card data in XLSX exports. Missing means true for older projects. */
  includeInDataExport?: boolean;
  /** Text: hide the complete text element when the card's text value is blank. Defaults to true. */
  invisibleIfEmpty?: boolean;
  /** Shape/image: link visibility to the selected text element's ID. */
  linkedTextId?: string;
  /** Overflow continues in this text element in the same template. */
  textFlowNextId?:string;
  /** Anchor target (any element); undefined falls back to legacy linkedTextId. */
  anchorTargetId?: string;
  /** Each child edge may track the matching or opposite parallel target edge. */
  anchorTargetLeft?: 'Left'|'Right'; anchorTargetRight?: 'Left'|'Right';
  anchorTargetTop?: 'Top'|'Bottom'; anchorTargetBottom?: 'Top'|'Bottom';
  /** Optional positional/size anchors to the selected element. */
  anchorLeft?: boolean; anchorRight?: boolean; anchorTop?: boolean; anchorBottom?: boolean;
  /** Signed edge offsets from the linked text rectangle, in design pixels. */
  anchorOffsetLeft?: number; anchorOffsetRight?: number;
  anchorOffsetTop?: number; anchorOffsetBottom?: number;
  /** Optional per-edge offset suppression while the anchor target is invisible. */
  anchorIgnoreOffsetWhenHiddenLeft?: boolean; anchorIgnoreOffsetWhenHiddenRight?: boolean;
  anchorIgnoreOffsetWhenHiddenTop?: boolean; anchorIgnoreOffsetWhenHiddenBottom?: boolean;
  shape: 'rect' | 'ellipse'; radius: number;
  fillMode: 'none' | 'solid' | 'gradient';
  fill1: string; fill2: string; gradientAngle: number;
  borderWidth: number; borderColor: string;
  /** Per-element pixel-alpha shadow. Missing/false means no shadow in legacy files. */
  shadowEnabled?: boolean; shadowColor?: string; shadowOpacity?: number;
  /** Shadow offset and circular spread, stored as 96-DPI design coordinates. */
  shadowOffsetX?: number; shadowOffsetY?: number; shadowSpread?: number;
  /** Legacy overall opacity (0–100), used as the fallback for older documents. */
  opacity?: number;
  /** Independent component opacities (0–100). Missing values use legacy opacity or 100. */
  fillOpacity?: number;
  borderOpacity?: number;
  textOpacity?: number;
  text: string; font: string; fontSize: number; fontWeight: number;
  italic: boolean; underline: boolean; color: string;
  align: 'left' | 'center' | 'right'; valign: 'top' | 'middle' | 'bottom';
  lineHeight: number; letterSpacing: number;
  /** Auto-fit text separately along each axis. Missing means off (legacy compatibility). */
  autoWidth?: boolean; autoHeight?: boolean;
  /** Non-text margins inside the coloured/bordered text box, in 96-DPI design pixels. */
  gutterLeft?: number; gutterRight?: number; gutterTop?: number; gutterBottom?: number;
  imageFit: 'cover' | 'contain' | 'width' | 'height' | 'stretch' | 'free';
  imgScale: number; imgOffsetX: number; imgOffsetY: number;
  /** Transform image content about the frame centre, leaving frame and border intact. */
  imgFlipX?: boolean; imgFlipY?: boolean; imgRotation?: number;
  autoSet: string; autoMode: 'cycle' | 'sequence' | 'random' | 'single';
  /** Filename in autoSet used for every card when autoMode is single. */
  singleImage?: string;
}
export type ShadowOverlapMode = 'add' | 'merge';
/** Legacy test-build data, migrated to frame elements on load. */
export interface LayoutGroup {id:string;name:string;members:string[];gap:number;topMargin:number;bottomMargin:number;topId:string;bottomId:string;align:'start'|'center'|'end';}
export interface CardTemplate { layoutGroups?:LayoutGroup[]; id?:string; guides?:CardGuides; shadowOverlapMode?: ShadowOverlapMode; name: string; width: number; height: number; unit: Units; dpi: number; background: string; elements: CardElement[]; }
export interface ImageAsset { name: string; data: string; }
export interface ImageSet { id: string; name: string; images: ImageAsset[]; }
export interface CardSet {id:string;name:string;frontTemplateId:string;backTemplateId?:string;}
export type CardSide='front'|'back';
export interface StagedCard { id: string; name: string; setId?:string; backExtraElements?:CardElement[]; values: Record<string,string>; overrides: Record<string,Partial<CardElement>>; extraElements: CardElement[]; printEnabled?: boolean; printQuantity?: number; printBack?: string; }
/** Font binary carried inside projects/templates for consistent cross-device rendering. */
export interface EmbeddedFont { family:string; filename:string; data:string; weight?:number; style?:'normal'|'italic'; }
/** Monochrome inline artwork; scale and baseline offset are font-relative. */
export interface InlineSymbol {code:string;name:string;data:string;width:number;height:number;scale:number;offset:number;}
export interface StudioProject {
  symbols?:InlineSymbol[];
  printSetup?: PrintOptions;
  type: 'cardstudio-project'; version: number; projectName: string;
  /** Legacy template alias, resolved to the actively edited template at runtime. */
  template: CardTemplate;
  templates?:CardTemplate[]; cardSets?:CardSet[];
  selectedTemplateId?:string; side?:CardSide;
  /** Display both sides without changing the active editing/export side. */
  showBothSides?:boolean;
  sets: ImageSet[]; cards: StagedCard[]; fonts?: EmbeddedFont[];
  mode: 'template' | 'cards'; cardIndex: number; selected: string | null; zoom: number;
}

"use client";

import { useEffect, useRef } from "react";
import type { Map as LeafletMap, LayerGroup } from "leaflet";
import { residentSupportColors, residentSupportLabels, type ResidentModel } from "@/types/models";

/**
 * 町民の訪問先を地図に出す。
 *
 * Leaflet + OpenStreetMap を使う。Google Maps ではないのは、このアプリが
 * output:'export' の静的サイトで、APIキーを埋め込むとブラウザに露出するため
 * （リファラ制限で守る運用と、キーの発行・請求先の管理が要る）。Leaflet なら
 * キーも課金も無しで、ピンの色分けとクラスタ表示までは同じことができる。
 *
 * Leaflet は import された時点で window を触るので、SSR（next build 時の
 * プリレンダー）で落ちる。動的 import で、ブラウザに乗ってから読み込む。
 */

interface Props {
  residents: ResidentModel[];
  /** ピンを選んだとき。詳細シートを開く。 */
  onSelect?: (resident: ResidentModel) => void;
  /**
   * 地図をタップしたとき。住所から座標が取れなかった町民を、手で置き直すのに使う。
   * 渡さなければタップは無反応（一覧からの閲覧用）。
   */
  onPickLocation?: (latlng: { latitude: number; longitude: number }) => void;
  className?: string;
}

/** 初期表示の中心。大牟田市役所付近。 */
const DEFAULT_CENTER: [number, number] = [33.0301, 130.4453];
const DEFAULT_ZOOM = 14;

export function ResidentMap({ residents, onSelect, onPickLocation, className }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerLayerRef = useRef<LayerGroup | null>(null);
  /** ピンが入る範囲へ一度でも寄せたか。2回目以降は議員の表示位置を触らない。 */
  const fittedRef = useRef(false);
  /*
   * コールバックは毎レンダーで新しい関数になる。これを effect の依存に入れると
   * 地図を作り直してしまい、操作中に表示位置が戻る。ref 経由で最新版を読む。
   */
  const onSelectRef = useRef(onSelect);
  const onPickRef = useRef(onPickLocation);
  useEffect(() => {
    onSelectRef.current = onSelect;
    onPickRef.current = onPickLocation;
  });

  // 地図の生成は一度だけ
  useEffect(() => {
    let disposed = false;

    (async () => {
      const L = await import("leaflet");
      if (disposed || !containerRef.current || mapRef.current) return;

      const map = L.map(containerRef.current, {
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        // 印刷・スクショ抑止の観点とは別に、単純に画面が狭いので余計な操作系は減らす
        zoomControl: true,
        attributionControl: true,
      });

      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);

      map.on("click", (e) => {
        onPickRef.current?.({ latitude: e.latlng.lat, longitude: e.latlng.lng });
      });

      markerLayerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
    })();

    return () => {
      disposed = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markerLayerRef.current = null;
    };
  }, []);

  // ピンの描き直し
  useEffect(() => {
    let disposed = false;

    (async () => {
      const L = await import("leaflet");
      if (disposed) return;
      const layer = markerLayerRef.current;
      const map = mapRef.current;
      if (!layer || !map) return;

      layer.clearLayers();

      const located = residents.filter(
        (r) => typeof r.latitude === "number" && typeof r.longitude === "number"
      );

      for (const r of located) {
        const color = residentSupportColors[r.supportLevel];
        /*
         * 既定のピン画像はPNGを別ファイルで読むうえ、Next.jsのバンドルだと
         * パスがずれて出ないことがある。支持見込みで色を変えたいので、
         * どのみち自前で描く必要がある。
         */
        const marker = L.circleMarker([r.latitude!, r.longitude!], {
          radius: 9,
          color: "#ffffff",
          weight: 2,
          fillColor: color,
          fillOpacity: 1,
        });

        marker.bindTooltip(`${r.name}（${residentSupportLabels[r.supportLevel]}）`, {
          direction: "top",
          offset: [0, -8],
        });
        marker.on("click", (e) => {
          /*
           * ピンを押したときに、地図の click（座標の置き直し）まで走らせない。
           *
           * DOM の stopPropagation() では止まらない。Leaflet はマーカーから
           * 地図への伝播を自前で行っており、L.DomEvent.stopPropagation() が
           * 立てる _stopped の印しか見ないため。素の DOM API で止めたつもりに
           * なると、位置指定モードで既存のピンを押したときに「別の町民の座標が
           * そのピンの位置に書き換わる」という事故になる。
           */
          L.DomEvent.stopPropagation(e);
          onSelectRef.current?.(r);
        });
        marker.addTo(layer);
      }

      /*
       * 全部のピンが入る範囲へ寄せるのは最初の1回だけ。
       *
       * ピンの描き直しは訪問を記録するたび・検索文字を打つたびにも走るため、
       * 毎回寄せ直すと議員が拡げて見ていた場所が勝手に戻ってしまう。
       * 戸別訪問は「今いる区画を拡大したまま次の家へ」という使い方をするので、
       * 表示位置は触られたくない。
       */
      if (fittedRef.current) return;
      if (located.length === 1) {
        map.setView([located[0].latitude!, located[0].longitude!], DEFAULT_ZOOM);
        fittedRef.current = true;
      } else if (located.length > 1) {
        map.fitBounds(
          L.latLngBounds(located.map((r) => [r.latitude!, r.longitude!] as [number, number])),
          { padding: [40, 40], maxZoom: 16 }
        );
        fittedRef.current = true;
      }
    })();

    return () => {
      disposed = true;
    };
  }, [residents]);

  return <div ref={containerRef} className={className} data-testid="resident-map" />;
}

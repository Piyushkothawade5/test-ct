'use client'

import { Alert, Card, Descriptions, Empty, Table, Tag, Typography } from 'antd'
import { canUseOnTechnicalInstruction, conductorSummary, coreElementLabel, coreSummary, ratioLabel } from '@/lib/items/format'
import { itemTypeLabels, type CoreElement, type ItemRecord, type WindingSegment } from '@/lib/items/types'

const dash = (v: string | number | null | undefined, suffix = '') => (v === null || v === undefined || v === '' ? '—' : `${v}${suffix}`)

function dimensionText(e: CoreElement) {
  return e.shape === 'circular'
    ? `ID ${e.innerDiameter} · OD ${e.outerDiameter} · H ${e.height} mm`
    : `In ${e.innerWidth}×${e.innerHeight} · Out ${e.outerWidth}×${e.outerHeight} · Stack ${e.stackHeight} mm`
}

export function ItemView({ item }: { item: ItemRecord }) {
  const drawingUrl = `/api/items/${item.id}/drawing`
  const cores = item.cores.map((slot, i) => ({ slot: i + 1, ...slot })).filter((s) => s.elements.length)

  return (
    <div className="flex flex-col gap-4">
      {!canUseOnTechnicalInstruction(item.itemType) && (
        <Alert type="warning" showIcon message="VT items can be used on Work Orders but not on Technical Instructions." />
      )}

      <Card title="Identity">
        <Descriptions
          column={{ xs: 1, md: 2, lg: 3 }}
          items={[
            { key: 'code', label: 'Our Item Code', children: <span className="font-mono">{item.itemCode}</span> },
            {
              key: 'type',
              label: 'Item code type',
              children: <Tag color={item.itemType === 'CT' ? 'geekblue' : 'orange'}>{itemTypeLabels[item.itemType]}</Tag>,
            },
            { key: 'ct', label: 'CT Type', children: dash(item.ctType) },
            { key: 'cpc', label: 'Customer Part Code', children: dash(item.customerPartCode) },
            { key: 'cust', label: 'Default Customer', children: dash(item.defaultCustomer) },
            { key: 'ratio', label: 'Ratio', children: dash(ratioLabel(item.primaryRatios, item.secondaryRatios)) },
          ]}
        />
      </Card>

      <Card title="Core particulars">
        {cores.length ? (
          <div className="flex flex-col gap-4">
            {cores.map((slot) => (
              <div key={slot.slot} className="flex flex-col gap-2">
                <Typography.Text strong>{`Core ${slot.slot}: ${coreSummary(slot)}`}</Typography.Text>
                <Table<CoreElement & { key: number }>
                  size="small"
                  pagination={false}
                  dataSource={slot.elements.map((e, key) => ({ ...e, key }))}
                  columns={[
                    { title: 'Element', render: (_, __, i) => i + 1, width: 80 },
                    { title: 'Shape', dataIndex: 'shape', render: (s: string) => s[0].toUpperCase() + s.slice(1) },
                    { title: 'Material', dataIndex: 'material' },
                    { title: 'Dimensions', key: 'dims', render: (_, e) => dimensionText(e) },
                    { title: 'Notes', dataIndex: 'notes', render: (v) => dash(v) },
                  ]}
                  scroll={{ x: 600 }}
                  aria-label={`Core ${slot.slot} elements: ${slot.elements.map(coreElementLabel).join(', ')}`}
                />
              </div>
            ))}
          </div>
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No core elements recorded" />
        )}
      </Card>

      <Card title="Windings">
        {item.windings.length ? (
          <Table<WindingSegment>
            size="small"
            rowKey="segment"
            pagination={false}
            dataSource={item.windings}
            columns={[
              { title: 'Segment', dataIndex: 'segment' },
              { title: 'Turns', dataIndex: 'turns' },
              { title: 'Conductors', key: 'c', render: (_, w) => conductorSummary(w) },
            ]}
          />
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No windings recorded" />
        )}
      </Card>

      <Card title="Specifications">
        <Descriptions
          column={{ xs: 1, md: 2, lg: 3 }}
          items={[
            { key: 'bil', label: 'BIL', children: dash(item.bil) },
            { key: 'freq', label: 'Frequency', children: dash(item.frequencyHz, ' Hz') },
            { key: 'stc', label: 'STC', children: dash(item.stc) },
            { key: 'sc', label: 'Secondary connection', children: dash(item.secondaryConnection) },
            { key: 'wl', label: 'Wire length', children: dash(item.wireLengthMm, ' mm') },
            { key: 'wc', label: 'Wire colour', children: dash(item.wireColour) },
            { key: 'st', label: 'Secondary terminal', children: dash(item.secondaryTerminal) },
            { key: 'dim', label: 'Dimensions', children: dash(item.dimensions) },
            { key: 'std', label: 'Reference standard', children: dash(item.referenceStandard) },
            { key: 'ins', label: 'Insulation class', children: dash(item.insulationClass) },
            { key: 'ga', label: 'GA drawing no.', children: dash(item.gaDrawing) },
          ]}
        />
      </Card>

      <Card title="Drawing">
        {item.drawing ? (
          <div className="flex flex-col gap-3">
            <a href={drawingUrl} target="_blank" rel="noreferrer">
              {`${item.drawing.fileName} (${Math.ceil(item.drawing.sizeBytes / 1024)} KB)`}
            </a>
            {item.drawing.mimeType.startsWith('image/') && (
              <img
                src={drawingUrl}
                alt={`Drawing for item ${item.itemCode}`}
                className="max-h-96 w-auto self-start rounded border border-gray-4"
              />
            )}
          </div>
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No drawing uploaded" />
        )}
      </Card>
    </div>
  )
}

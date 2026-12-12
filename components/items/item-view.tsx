'use client'

import { Alert, Card, Descriptions, Empty, Table, Tabs, Tag, Typography } from 'antd'
import {
  canUseOnTechnicalInstruction,
  conductorSummary,
  coreElementLabel,
  coreSummary,
  coreTotalTurns,
  isCoreUsed,
  ratioLabel,
} from '@/lib/items/format'
import { itemTypeLabels, type CoreElement, type ItemRecord, type WindingSegment } from '@/lib/items/types'

const dash = (v: string | number | null | undefined, suffix = '') => (v === null || v === undefined || v === '' ? '—' : `${v}${suffix}`)

function dimensionText(e: CoreElement) {
  return e.shape === 'circular'
    ? `ID ${e.innerDiameter} · OD ${e.outerDiameter} · H ${e.height} mm`
    : `In ${e.innerWidth}×${e.innerHeight} · Out ${e.outerWidth}×${e.outerHeight} · Stack ${e.stackHeight} mm`
}

export function ItemView({ item }: { item: ItemRecord }) {
  const drawingUrl = `/api/items/${item.id}/drawing`
  const cores = item.cores.map((slot, i) => ({ slot: i + 1, ...slot })).filter((s) => isCoreUsed(item.cores[s.slot - 1]))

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

      <Card title="Electrical details">
        <Descriptions
          column={{ xs: 1, md: 2, lg: 3 }}
          items={[
            { key: 'rv', label: 'Rated voltage', children: dash(item.ratedVoltage) },
            { key: 'stc', label: 'STC', children: dash(item.stc) },
            { key: 'bil', label: 'Insulation level', children: dash(item.bil) },
            { key: 'freq', label: 'Frequency', children: dash(item.frequencyHz, ' Hz') },
            { key: 'std', label: 'Reference standard', children: dash(item.referenceStandard) },
          ]}
        />
      </Card>

      <Card title="Core details">
        {cores.length ? (
          <Tabs
            items={cores.map((slot) => ({
              key: String(slot.slot),
              label: `Core ${slot.slot}`,
              children: (
                <div className="flex flex-col gap-4">
                  <Descriptions
                    size="small"
                    column={{ xs: 1, md: 2, lg: 3 }}
                    items={[
                      { key: 'r', label: 'Ratio', children: dash(slot.ratio) },
                      { key: 'b', label: 'Burden', children: dash(slot.burdenVa, ' VA') },
                      { key: 'ac', label: 'Accuracy class', children: dash(slot.accuracyClass) },
                      { key: 'isf', label: 'ISF', children: dash(slot.isf) },
                      { key: 'kv', label: 'Min. knee pt. voltage', children: dash(slot.kneePointVoltage, ' V') },
                      { key: 'rct', label: 'Max. Rct @ 75°C', children: dash(slot.maxRct, ' Ω') },
                      { key: 'ie', label: 'Max. exc. current', children: dash(slot.maxExcitationCurrent) },
                      { key: 'cw', label: 'Core weight', children: dash(slot.coreWeightKg, ' kg') },
                      { key: 'tt', label: 'Sec. total turns', children: dash(coreTotalTurns(slot.windings)) },
                      { key: 'tm', label: 'Sec. terminal marking', children: dash(slot.secTerminalMarking) },
                      { key: 'scw', label: 'Sec. copper weight', children: dash(slot.secCopperWeightKg, ' kg') },
                      { key: 'fd', label: 'Finished core dim.', children: dash(slot.finishedCoreDim) },
                      { key: 'sc', label: 'Sec. connection', children: dash(slot.secConnection) },
                      { key: 'wl', label: 'Wire length', children: dash(slot.wireLengthMm, ' mm') },
                      { key: 'wc', label: 'Wire colour', children: dash(slot.wireColour) },
                    ]}
                  />
                  {slot.elements.length > 0 && (
                    <div className="flex flex-col gap-2">
                      <Typography.Text strong>{`Core build: ${coreSummary(slot)}`}</Typography.Text>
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
                  )}
                  {slot.windings.length > 0 && (
                    <div className="flex flex-col gap-2">
                      <Typography.Text strong>Secondary winding</Typography.Text>
                      <Table<WindingSegment>
                        size="small"
                        rowKey="segment"
                        pagination={false}
                        dataSource={slot.windings}
                        columns={[
                          { title: 'Segment', dataIndex: 'segment' },
                          { title: 'Turns', dataIndex: 'turns' },
                          { title: 'Conductors', key: 'c', render: (_, w) => conductorSummary(w) },
                        ]}
                      />
                    </div>
                  )}
                </div>
              ),
            }))}
          />
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No cores recorded" />
        )}
      </Card>

      <Card title="Additional details">
        <Descriptions
          column={{ xs: 1, md: 2, lg: 3 }}
          items={[
            { key: 'dim', label: 'CT final dimensions', children: dash(item.dimensions) },
            { key: 'ga', label: 'GA drawing no.', children: dash(item.gaDrawing) },
            { key: 'ins', label: 'Insulation class', children: dash(item.insulationClass) },
            { key: 'ti', label: 'Reference TI', children: dash(item.refTi) },
            { key: 'pt', label: 'Primary turns', children: dash(item.primaryTurns) },
            { key: 'pc', label: 'Primary copper', children: dash(item.primaryCopper) },
            { key: 'f', label: 'Former', children: dash(item.former) },
            { key: 'pl', label: 'Primary length', children: dash(item.primaryLengthMm, ' mm') },
            { key: 'pw', label: 'Primary weight', children: dash(item.primaryWeightKg, ' kg') },
            { key: 'st', label: 'Secondary terminal', children: dash(item.secondaryTerminal) },
            { key: 'tw', label: 'Total weight', children: dash(item.totalWeightKg, ' kg') },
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

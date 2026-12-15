package com.plantpulse.account.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "custom_field_values", uniqueConstraints = @UniqueConstraint(columnNames = {"entity_id", "field_def_id"}))
public class CustomFieldValue {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "entity_id", nullable = false)
    private Long entityId;

    @Column(name = "field_def_id", nullable = false)
    private Long fieldDefId;

    @Column(name = "text_value", length = 512)
    private String textValue;

    @Column(name = "number_value")
    private BigDecimal numberValue;
}
